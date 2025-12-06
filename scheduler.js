const cron = require('node-cron');
const db = require('./database');
const checker = require('./checker');
const notifier = require('./notifier');
require('dotenv').config();

const SCHEDULE = process.env.CHECK_SCHEDULE || '0 2 * * *'; // Default: 2 AM daily
let scheduledTask = null;

/**
 * Perform domain availability checks
 */
async function performChecks() {
    console.log('\n🔍 Starting scheduled domain checks...');
    console.log(`Time: ${new Date().toLocaleString()}`);

    try {
        // Get domains that need checking
        const domains = await db.domains.getNeedingCheck();

        if (domains.length === 0) {
            console.log('No domains need checking at this time.');
            return;
        }

        console.log(`Found ${domains.length} domain(s) to check`);

        // Check each domain
        const domainNames = domains.map(d => d.domain_name);
        const results = await checker.checkMultipleDomains(domainNames, (current, total, domain, result) => {
            console.log(`[${current}/${total}] Checked ${domain}`);
        });

        // Update database and send notifications
        let availableCount = 0;
        for (let i = 0; i < results.length; i++) {
            const result = results[i];
            const domain = domains[i];

            if (result.error) {
                console.error(`Error checking ${result.domain}: ${result.error}`);
                continue;
            }

            const newStatus = result.available ? 'available' : 'registered';
            const oldStatus = domain.status;

            // Update domain status
            await db.domains.updateStatus(domain.id, newStatus);

            // Send notification if status changed to available
            if (newStatus === 'available' && oldStatus !== 'available') {
                availableCount++;
                notifier.notifyDomainAvailable({
                    id: domain.id,
                    domain_name: result.domain,
                    status: newStatus,
                    method: result.method
                });
            }
        }

        // Get API stats
        const stats = checker.getApiStats();
        console.log(`\n✓ Check completed!`);
        console.log(`  - Domains checked: ${results.length}`);
        console.log(`  - Newly available: ${availableCount}`);
        console.log(`  - API calls today: ${stats.apiCallsToday}`);
        console.log(`  - Remaining calls: ${stats.remainingToday}`);

    } catch (error) {
        console.error('Error during scheduled check:', error);
    }
}

/**
 * Start the scheduled checker
 */
function startScheduler() {
    if (scheduledTask) {
        console.log('Scheduler already running');
        return;
    }

    // Validate cron expression
    if (!cron.validate(SCHEDULE)) {
        console.error(`Invalid cron schedule: ${SCHEDULE}`);
        return;
    }

    scheduledTask = cron.schedule(SCHEDULE, performChecks, {
        scheduled: true,
        timezone: "America/New_York" // Adjust to your timezone
    });

    console.log(`✓ Scheduler started with schedule: ${SCHEDULE}`);
    console.log(`  Next check will run at the scheduled time`);
}

/**
 * Stop the scheduled checker
 */
function stopScheduler() {
    if (scheduledTask) {
        scheduledTask.stop();
        scheduledTask = null;
        console.log('Scheduler stopped');
    }
}

/**
 * Trigger an immediate check (manual)
 */
async function triggerImmediateCheck() {
    console.log('Manual check triggered');
    await performChecks();
}

/**
 * Get scheduler status
 */
function getStatus() {
    return {
        running: scheduledTask !== null,
        schedule: SCHEDULE,
        nextRun: scheduledTask ? 'Based on cron schedule' : 'Not scheduled'
    };
}

module.exports = {
    startScheduler,
    stopScheduler,
    triggerImmediateCheck,
    getStatus,
    performChecks
};
