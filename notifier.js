/**
 * Notification system for domain availability alerts
 * Manages connected clients and sends real-time notifications
 */

const connectedClients = new Set();

/**
 * Register a new SSE client for notifications
 */
function registerClient(res) {
    // Set headers for Server-Sent Events
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*'
    });

    // Add client to connected set
    connectedClients.add(res);
    console.log(`✓ Client connected for notifications (${connectedClients.size} total)`);

    // Send initial connection confirmation
    res.write('data: {"type":"connected","message":"Notification stream connected"}\n\n');

    // Keep connection alive with periodic heartbeat
    const heartbeat = setInterval(() => {
        res.write(': heartbeat\n\n');
    }, 30000); // Every 30 seconds

    // Handle client disconnect
    res.on('close', () => {
        clearInterval(heartbeat);
        connectedClients.delete(res);
        console.log(`Client disconnected (${connectedClients.size} remaining)`);
    });
}

/**
 * Send notification to all connected clients
 */
function sendNotification(notification) {
    const data = JSON.stringify(notification);
    const message = `data: ${data}\n\n`;

    connectedClients.forEach(client => {
        try {
            client.write(message);
        } catch (error) {
            console.error('Error sending notification to client:', error);
            connectedClients.delete(client);
        }
    });

    console.log(`📢 Notification sent to ${connectedClients.size} client(s)`);
}

/**
 * Notify about domain availability
 */
function notifyDomainAvailable(domain) {
    const notification = {
        type: 'domain_available',
        timestamp: new Date().toISOString(),
        domain: {
            id: domain.id,
            name: domain.domain_name,
            status: domain.status,
            method: domain.method || 'unknown'
        },
        message: `🎉 Domain available: ${domain.domain_name}`,
        title: 'Domain Available!',
        body: `${domain.domain_name} is now available for registration!`
    };

    sendNotification(notification);
    console.log(`🎉 Domain available notification: ${domain.domain_name}`);
}

/**
 * Notify about check completion
 */
function notifyCheckComplete(stats) {
    const notification = {
        type: 'check_complete',
        timestamp: new Date().toISOString(),
        stats,
        message: `Check completed: ${stats.checked} domains checked, ${stats.available} available`
    };

    sendNotification(notification);
}

/**
 * Notify about errors
 */
function notifyError(error) {
    const notification = {
        type: 'error',
        timestamp: new Date().toISOString(),
        message: error.message || 'An error occurred',
        error: error.toString()
    };

    sendNotification(notification);
}

/**
 * Get notification stats
 */
function getStats() {
    return {
        connectedClients: connectedClients.size,
        enabled: process.env.ENABLE_NOTIFICATIONS !== 'false'
    };
}

module.exports = {
    registerClient,
    sendNotification,
    notifyDomainAvailable,
    notifyCheckComplete,
    notifyError,
    getStats
};
