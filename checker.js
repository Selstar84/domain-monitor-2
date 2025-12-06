const axios = require('axios');
const whoiser = require('whoiser');
require('dotenv').config();

const APILAYER_API_KEY = process.env.APILAYER_API_KEY;
const USE_APILAYER = APILAYER_API_KEY && APILAYER_API_KEY !== 'your_api_key_here';

// Rate limiting for APILayer (3000 requests/month = ~100/day)
let apiCallsToday = 0;
let lastResetDate = new Date().toDateString();

function resetDailyCounter() {
    const today = new Date().toDateString();
    if (today !== lastResetDate) {
        apiCallsToday = 0;
        lastResetDate = today;
    }
}

/**
 * Check domain availability using APILayer WHOIS API
 */
async function checkWithAPILayer(domain) {
    try {
        const response = await axios.get(`https://api.apilayer.com/whois/query`, {
            params: { domain },
            headers: { 'apikey': APILAYER_API_KEY },
            timeout: 10000
        });

        apiCallsToday++;

        const data = response.data;

        // Check if domain is available based on WHOIS response
        // If no registrar or domain_name field, it's likely available
        if (!data.result || !data.result.domain_name) {
            return { available: true, method: 'apilayer', data };
        }

        // Check for common "not found" indicators
        const rawText = JSON.stringify(data).toLowerCase();
        if (rawText.includes('no match') ||
            rawText.includes('not found') ||
            rawText.includes('no entries found') ||
            rawText.includes('domain not found')) {
            return { available: true, method: 'apilayer', data };
        }

        // If we have registrar info, domain is registered
        if (data.result.registrar || data.result.creation_date) {
            return { available: false, method: 'apilayer', data };
        }

        // Default to registered if uncertain
        return { available: false, method: 'apilayer', data };

    } catch (error) {
        if (error.response?.status === 404) {
            // 404 typically means domain not found = available
            return { available: true, method: 'apilayer', data: null };
        }
        throw error;
    }
}

/**
 * Check domain availability using whoiser (self-hosted fallback)
 */
async function checkWithWhoiser(domain) {
    try {
        const whoisData = await whoiser(domain, { timeout: 10000 });

        // Parse whoiser response
        const firstKey = Object.keys(whoisData)[0];
        const data = whoisData[firstKey];

        if (!data) {
            return { available: true, method: 'whoiser', data: whoisData };
        }

        // Check for text-based indicators
        const textData = typeof data === 'string' ? data : JSON.stringify(data);
        const lowerText = textData.toLowerCase();

        // Common indicators of available domains
        if (lowerText.includes('no match') ||
            lowerText.includes('not found') ||
            lowerText.includes('no entries found') ||
            lowerText.includes('domain not found') ||
            lowerText.includes('no data found') ||
            lowerText.includes('status: free') ||
            lowerText.includes('available for registration')) {
            return { available: true, method: 'whoiser', data: whoisData };
        }

        // Check for registered domain indicators
        if (typeof data === 'object' && (
            data['Registrar'] ||
            data['Creation Date'] ||
            data['Registrant Organization'] ||
            data['Domain Status'])) {
            return { available: false, method: 'whoiser', data: whoisData };
        }

        // If we have substantial data, assume registered
        if (textData.length > 200) {
            return { available: false, method: 'whoiser', data: whoisData };
        }

        // Default to available if minimal data
        return { available: true, method: 'whoiser', data: whoisData };

    } catch (error) {
        // WHOIS errors often indicate domain is available
        if (error.message?.includes('not found') ||
            error.message?.includes('no match')) {
            return { available: true, method: 'whoiser', data: null };
        }
        throw error;
    }
}

/**
 * Check domain availability with hybrid approach
 * Uses APILayer first, falls back to whoiser if needed
 */
async function checkDomainAvailability(domain) {
    resetDailyCounter();

    // Validate domain format
    const domainRegex = /^[a-z0-9]+([\-\.]{1}[a-z0-9]+)*\.[a-z]{2,}$/i;
    if (!domainRegex.test(domain)) {
        throw new Error('Invalid domain format');
    }

    let result;
    let error;

    // Try APILayer first if available and under daily limit
    if (USE_APILAYER && apiCallsToday < 90) { // Keep some buffer
        try {
            console.log(`Checking ${domain} with APILayer (call ${apiCallsToday + 1}/90)...`);
            result = await checkWithAPILayer(domain);
            console.log(`✓ ${domain}: ${result.available ? 'AVAILABLE' : 'REGISTERED'} (via ${result.method})`);
            return result;
        } catch (err) {
            console.log(`APILayer failed for ${domain}, falling back to whoiser...`);
            error = err;
        }
    }

    // Fallback to whoiser
    try {
        console.log(`Checking ${domain} with whoiser...`);
        result = await checkWithWhoiser(domain);
        console.log(`✓ ${domain}: ${result.available ? 'AVAILABLE' : 'REGISTERED'} (via ${result.method})`);
        return result;
    } catch (err) {
        console.error(`Both methods failed for ${domain}:`, err.message);
        throw new Error(`Failed to check domain: ${error?.message || err.message}`);
    }
}

/**
 * Check multiple domains with rate limiting
 */
async function checkMultipleDomains(domains, onProgress) {
    const results = [];
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

    for (let i = 0; i < domains.length; i++) {
        try {
            const result = await checkDomainAvailability(domains[i]);
            results.push({ domain: domains[i], ...result, error: null });

            if (onProgress) {
                onProgress(i + 1, domains.length, domains[i], result);
            }

            // Rate limiting: wait between requests
            if (i < domains.length - 1) {
                await delay(1000); // 1 second between requests
            }
        } catch (error) {
            results.push({
                domain: domains[i],
                available: null,
                error: error.message,
                method: 'error'
            });

            if (onProgress) {
                onProgress(i + 1, domains.length, domains[i], { error: error.message });
            }
        }
    }

    return results;
}

/**
 * Get current API usage stats
 */
function getApiStats() {
    resetDailyCounter();
    return {
        apiCallsToday,
        remainingToday: USE_APILAYER ? Math.max(0, 90 - apiCallsToday) : 'unlimited',
        usingAPILayer: USE_APILAYER,
        date: lastResetDate
    };
}

module.exports = {
    checkDomainAvailability,
    checkMultipleDomains,
    getApiStats
};
