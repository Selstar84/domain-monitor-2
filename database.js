const Database = require('better-sqlite3');
const { Client } = require('pg');
require('dotenv').config();

const DB_TYPE = process.env.DB_TYPE || 'sqlite';
let db;

// Initialize database based on environment
function initDatabase() {
    if (DB_TYPE === 'postgres') {
        // PostgreSQL for cloud deployment
        db = new Client({
            connectionString: process.env.DATABASE_URL,
            ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
        });
        db.connect();
        createPostgresTables();
    } else {
        // SQLite for local development
        const dbPath = process.env.DB_PATH || './domains.db';
        db = new Database(dbPath);
        createSQLiteTables();
    }
    console.log(`✓ Database initialized (${DB_TYPE})`);
}

// Create SQLite tables
function createSQLiteTables() {
    db.exec(`
    CREATE TABLE IF NOT EXISTS domains (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain_name TEXT UNIQUE NOT NULL,
      status TEXT DEFAULT 'checking',
      last_checked DATETIME,
      date_added DATETIME DEFAULT CURRENT_TIMESTAMP,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT UNIQUE NOT NULL,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain_id INTEGER,
      old_status TEXT,
      new_status TEXT,
      checked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_domain_status ON domains(status);
    CREATE INDEX IF NOT EXISTS idx_domain_last_checked ON domains(last_checked);
  `);
}

// Create PostgreSQL tables
async function createPostgresTables() {
    await db.query(`
    CREATE TABLE IF NOT EXISTS domains (
      id SERIAL PRIMARY KEY,
      domain_name TEXT UNIQUE NOT NULL,
      status TEXT DEFAULT 'checking',
      last_checked TIMESTAMP,
      date_added TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS settings (
      id SERIAL PRIMARY KEY,
      key TEXT UNIQUE NOT NULL,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS history (
      id SERIAL PRIMARY KEY,
      domain_id INTEGER REFERENCES domains(id) ON DELETE CASCADE,
      old_status TEXT,
      new_status TEXT,
      checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_domain_status ON domains(status);
    CREATE INDEX IF NOT EXISTS idx_domain_last_checked ON domains(last_checked);
  `);
}

// Domain operations
const domainOps = {
    // Add a new domain
    add(domainName, notes = '') {
        if (DB_TYPE === 'postgres') {
            return db.query(
                'INSERT INTO domains (domain_name, notes) VALUES ($1, $2) RETURNING *',
                [domainName.toLowerCase().trim(), notes]
            ).then(res => res.rows[0]);
        } else {
            const stmt = db.prepare('INSERT INTO domains (domain_name, notes) VALUES (?, ?)');
            const result = stmt.run(domainName.toLowerCase().trim(), notes);
            return this.getById(result.lastInsertRowid);
        }
    },

    // Get all domains
    getAll() {
        if (DB_TYPE === 'postgres') {
            return db.query('SELECT * FROM domains ORDER BY date_added DESC').then(res => res.rows);
        } else {
            return db.prepare('SELECT * FROM domains ORDER BY date_added DESC').all();
        }
    },

    // Get domain by ID
    getById(id) {
        if (DB_TYPE === 'postgres') {
            return db.query('SELECT * FROM domains WHERE id = $1', [id]).then(res => res.rows[0]);
        } else {
            return db.prepare('SELECT * FROM domains WHERE id = ?').get(id);
        }
    },

    // Get domains by status
    getByStatus(status) {
        if (DB_TYPE === 'postgres') {
            return db.query('SELECT * FROM domains WHERE status = $1', [status]).then(res => res.rows);
        } else {
            return db.prepare('SELECT * FROM domains WHERE status = ?').all(status);
        }
    },

    // Update domain status
    updateStatus(id, newStatus) {
        const domain = this.getById(id);
        if (!domain) return null;

        const now = new Date().toISOString();

        if (DB_TYPE === 'postgres') {
            return db.query(
                'UPDATE domains SET status = $1, last_checked = $2 WHERE id = $3 RETURNING *',
                [newStatus, now, id]
            ).then(res => {
                // Log to history if status changed
                if (domain.status !== newStatus) {
                    db.query(
                        'INSERT INTO history (domain_id, old_status, new_status) VALUES ($1, $2, $3)',
                        [id, domain.status, newStatus]
                    );
                }
                return res.rows[0];
            });
        } else {
            const stmt = db.prepare('UPDATE domains SET status = ?, last_checked = ? WHERE id = ?');
            stmt.run(newStatus, now, id);

            // Log to history if status changed
            if (domain.status !== newStatus) {
                db.prepare('INSERT INTO history (domain_id, old_status, new_status) VALUES (?, ?, ?)')
                    .run(id, domain.status, newStatus);
            }

            return this.getById(id);
        }
    },

    // Delete domain
    delete(id) {
        if (DB_TYPE === 'postgres') {
            return db.query('DELETE FROM domains WHERE id = $1', [id]);
        } else {
            return db.prepare('DELETE FROM domains WHERE id = ?').run(id);
        }
    },

    // Get domains that need checking (not checked today or never checked)
    getNeedingCheck() {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayISO = yesterday.toISOString();

        if (DB_TYPE === 'postgres') {
            return db.query(
                'SELECT * FROM domains WHERE last_checked IS NULL OR last_checked < $1',
                [yesterdayISO]
            ).then(res => res.rows);
        } else {
            return db.prepare(
                'SELECT * FROM domains WHERE last_checked IS NULL OR last_checked < ?'
            ).all(yesterdayISO);
        }
    }
};

// Settings operations
const settingsOps = {
    get(key) {
        if (DB_TYPE === 'postgres') {
            return db.query('SELECT value FROM settings WHERE key = $1', [key])
                .then(res => res.rows[0]?.value);
        } else {
            return db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value;
        }
    },

    set(key, value) {
        if (DB_TYPE === 'postgres') {
            return db.query(
                'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2',
                [key, value]
            );
        } else {
            return db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
        }
    }
};

// History operations
const historyOps = {
    getForDomain(domainId, limit = 10) {
        if (DB_TYPE === 'postgres') {
            return db.query(
                'SELECT * FROM history WHERE domain_id = $1 ORDER BY checked_at DESC LIMIT $2',
                [domainId, limit]
            ).then(res => res.rows);
        } else {
            return db.prepare(
                'SELECT * FROM history WHERE domain_id = ? ORDER BY checked_at DESC LIMIT ?'
            ).all(domainId, limit);
        }
    }
};

module.exports = {
    initDatabase,
    domains: domainOps,
    settings: settingsOps,
    history: historyOps,
    getDb: () => db
};
