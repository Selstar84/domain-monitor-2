const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./database');
const checker = require('./checker');
const scheduler = require('./scheduler');
const notifier = require('./notifier');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Initialize database
db.initDatabase();

// Start scheduler
scheduler.startScheduler();

// ============= API ENDPOINTS =============

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        scheduler: scheduler.getStatus(),
        notifications: notifier.getStats(),
        apiStats: checker.getApiStats()
    });
});

// Get all domains
app.get('/api/domains', async (req, res) => {
    try {
        const domains = await db.domains.getAll();
        res.json({ success: true, domains });
    } catch (error) {
        console.error('Error fetching domains:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Add a single domain
app.post('/api/domains', async (req, res) => {
    try {
        const { domain, notes } = req.body;

        if (!domain) {
            return res.status(400).json({ success: false, error: 'Domain name is required' });
        }

        // Validate domain format
        const domainRegex = /^[a-z0-9]+([\-\.]{1}[a-z0-9]+)*\.[a-z]{2,}$/i;
        if (!domainRegex.test(domain)) {
            return res.status(400).json({ success: false, error: 'Invalid domain format' });
        }

        const newDomain = await db.domains.add(domain, notes || '');
        res.json({ success: true, domain: newDomain });
    } catch (error) {
        if (error.message.includes('UNIQUE constraint failed')) {
            res.status(409).json({ success: false, error: 'Domain already exists' });
        } else {
            console.error('Error adding domain:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
});

// Bulk add domains
app.post('/api/domains/bulk', async (req, res) => {
    try {
        const { domains } = req.body;

        if (!domains || !Array.isArray(domains)) {
            return res.status(400).json({ success: false, error: 'Domains array is required' });
        }

        const results = {
            added: [],
            skipped: [],
            errors: []
        };

        for (const domainData of domains) {
            const domain = typeof domainData === 'string' ? domainData : domainData.domain;
            const notes = typeof domainData === 'object' ? domainData.notes : '';

            try {
                // Validate domain format
                const domainRegex = /^[a-z0-9]+([\-\.]{1}[a-z0-9]+)*\.[a-z]{2,}$/i;
                if (!domainRegex.test(domain)) {
                    results.errors.push({ domain, error: 'Invalid format' });
                    continue;
                }

                const newDomain = await db.domains.add(domain, notes);
                results.added.push(newDomain);
            } catch (error) {
                if (error.message.includes('UNIQUE constraint failed')) {
                    results.skipped.push({ domain, reason: 'Already exists' });
                } else {
                    results.errors.push({ domain, error: error.message });
                }
            }
        }

        res.json({
            success: true,
            summary: {
                total: domains.length,
                added: results.added.length,
                skipped: results.skipped.length,
                errors: results.errors.length
            },
            results
        });
    } catch (error) {
        console.error('Error bulk adding domains:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Delete a domain
app.delete('/api/domains/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await db.domains.delete(parseInt(id));
        res.json({ success: true, message: 'Domain deleted' });
    } catch (error) {
        console.error('Error deleting domain:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Update domain status
app.put('/api/domains/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { status, notes } = req.body;

        if (status) {
            const updated = await db.domains.updateStatus(parseInt(id), status);
            res.json({ success: true, domain: updated });
        } else {
            res.status(400).json({ success: false, error: 'Status is required' });
        }
    } catch (error) {
        console.error('Error updating domain:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get domain history
app.get('/api/domains/:id/history', async (req, res) => {
    try {
        const { id } = req.params;
        const history = await db.history.getForDomain(parseInt(id));
        res.json({ success: true, history });
    } catch (error) {
        console.error('Error fetching history:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Check a single domain immediately
app.post('/api/domains/:id/check', async (req, res) => {
    try {
        const { id } = req.params;
        const domain = await db.domains.getById(parseInt(id));

        if (!domain) {
            return res.status(404).json({ success: false, error: 'Domain not found' });
        }

        const result = await checker.checkDomainAvailability(domain.domain_name);
        const newStatus = result.available ? 'available' : 'registered';

        const updated = await db.domains.updateStatus(parseInt(id), newStatus);

        res.json({
            success: true,
            domain: updated,
            checkResult: result
        });
    } catch (error) {
        console.error('Error checking domain:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Trigger immediate check for all domains
app.post('/api/check-now', async (req, res) => {
    try {
        // Run check in background
        scheduler.performChecks().catch(err => {
            console.error('Background check error:', err);
        });

        res.json({
            success: true,
            message: 'Domain check started',
            note: 'Check is running in the background. You will receive notifications when complete.'
        });
    } catch (error) {
        console.error('Error triggering check:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get API statistics
app.get('/api/stats', (req, res) => {
    try {
        const stats = checker.getApiStats();
        res.json({ success: true, stats });
    } catch (error) {
        console.error('Error fetching stats:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Settings endpoints
app.get('/api/settings', async (req, res) => {
    try {
        const notificationEnabled = await db.settings.get('notifications_enabled') || 'true';
        const checkSchedule = await db.settings.get('check_schedule') || process.env.CHECK_SCHEDULE;

        res.json({
            success: true,
            settings: {
                notificationsEnabled: notificationEnabled === 'true',
                checkSchedule,
                schedulerStatus: scheduler.getStatus()
            }
        });
    } catch (error) {
        console.error('Error fetching settings:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/settings', async (req, res) => {
    try {
        const { notificationsEnabled, checkSchedule } = req.body;

        if (notificationsEnabled !== undefined) {
            await db.settings.set('notifications_enabled', notificationsEnabled.toString());
        }

        if (checkSchedule) {
            await db.settings.set('check_schedule', checkSchedule);
            // Note: Would need to restart scheduler to apply new schedule
        }

        res.json({ success: true, message: 'Settings updated' });
    } catch (error) {
        console.error('Error updating settings:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Server-Sent Events endpoint for notifications
app.get('/api/notifications/stream', (req, res) => {
    notifier.registerClient(res);
});

// Serve frontend
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, () => {
    console.log('\n╔════════════════════════════════════════════╗');
    console.log('║   Domain Monitor Application Started      ║');
    console.log('╚════════════════════════════════════════════╝');
    console.log(`\n🌐 Server running at: http://localhost:${PORT}`);
    console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`💾 Database: ${process.env.DB_TYPE || 'sqlite'}`);
    console.log(`🔑 API Layer: ${process.env.APILAYER_API_KEY && process.env.APILAYER_API_KEY !== 'your_api_key_here' ? 'Configured' : 'Not configured (using fallback)'}`);
    console.log(`⏰ Check schedule: ${process.env.CHECK_SCHEDULE || '0 2 * * *'}`);
    console.log('\n✓ Ready to monitor domains!\n');
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully...');
    scheduler.stopScheduler();
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('\nSIGINT received, shutting down gracefully...');
    scheduler.stopScheduler();
    process.exit(0);
});
