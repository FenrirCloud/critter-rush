// Twitch EventSub Server for Critter Rush
// Handles Channel Points, Bits, and Subscription events

// Load environment variables from .env file
require('dotenv').config();

const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const axios = require('axios');
const crypto = require('crypto');

const app = express();
app.use(express.json());

// Serve static files from frontend directory
const path = require('path');
app.use(express.static(path.join(__dirname, 'frontend')));

// Also serve root overlay.html directly
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'frontend', 'overlay.html'));
});

const PORT = process.env.PORT || 3000;
const TWITCH_CLIENT_ID = process.env.TWITCH_CLIENT_ID;
const TWITCH_CLIENT_SECRET = process.env.TWITCH_CLIENT_SECRET;
const TWITCH_WEBHOOK_SECRET = process.env.TWITCH_WEBHOOK_SECRET || 'your-webhook-secret';
const BROADCASTER_ID = process.env.BROADCASTER_ID; // Your Twitch User ID

// WebSocket server for real-time communication with overlay
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Store connected overlay clients
const overlayClients = new Set();

wss.on('connection', (ws) => {
    console.log('Overlay client connected');
    overlayClients.add(ws);
    
    ws.on('close', () => {
        overlayClients.delete(ws);
        console.log('Overlay client disconnected');
    });
    
    ws.on('error', (error) => {
        console.error('WebSocket error:', error);
    });
});

// Broadcast message to all connected overlay clients
function broadcastToOverlays(data) {
    const message = JSON.stringify(data);
    overlayClients.forEach(client => {
        if (client.readyState === 1) { // WebSocket.OPEN
            client.send(message);
        }
    });
}

// Verify Twitch webhook signature
function verifySignature(req, body) {
    const signature = req.headers['twitch-eventsub-message-signature'];
    const timestamp = req.headers['twitch-eventsub-message-timestamp'];
    const messageId = req.headers['twitch-eventsub-message-id'];
    const messageType = req.headers['twitch-eventsub-message-type'];
    
    if (!signature || !timestamp || !messageId) {
        return false;
    }
    
    const hmac = crypto.createHmac('sha256', TWITCH_WEBHOOK_SECRET);
    hmac.update(messageId + timestamp + JSON.stringify(body));
    const expectedSignature = 'sha256=' + hmac.digest('hex');
    
    return crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature)
    );
}

// Handle Channel Point Redemptions
app.post('/webhook/channel-points', (req, res) => {
    if (!verifySignature(req, req.body)) {
        return res.status(403).send('Invalid signature');
    }
    
    const messageType = req.headers['twitch-eventsub-message-type'];
    
    // Handle challenge
    if (messageType === 'webhook_callback_verification') {
        return res.status(200).send(req.body.challenge);
    }
    
    // Handle notification
    if (messageType === 'notification') {
        const event = req.body.event;
        const username = event.user_name || event.user_login;
        const rewardTitle = event.reward?.title || '';
        const rewardCost = event.reward?.cost || 100;
        
        console.log(`Channel Points: ${username} redeemed "${rewardTitle}" for ${rewardCost} points`);
        
        // Determine action based on reward title
        const lowerTitle = rewardTitle.toLowerCase();
        
        if (lowerTitle.includes('join race') || lowerTitle.includes('enter race')) {
            // Fetch user info (async, don't wait)
            fetchTwitchUserInfo(username).then(userInfo => {
                broadcastToOverlays({
                    type: 'channel-points-join',
                    username,
                    userId: userInfo?.id || null,
                    displayName: userInfo?.displayName || username,
                    profilePictureUrl: userInfo?.profilePictureUrl || null,
                    amount: rewardCost,
                    buffType: 'points'
                });
            }).catch(() => {
                // Fallback if user info fetch fails
                broadcastToOverlays({
                    type: 'channel-points-join',
                    username,
                    userId: null,
                    displayName: username,
                    profilePictureUrl: null,
                    amount: rewardCost,
                    buffType: 'points'
                });
            });
        } else if (lowerTitle.includes('bet')) {
            // Extract critter name from reward title or use custom input
            const critterMatch = lowerTitle.match(/bet.*?(\w+)/i);
            const critterName = critterMatch ? critterMatch[1] : null;
            
            if (critterName) {
                broadcastToOverlays({
                    type: 'channel-points-bet',
                    username,
                    critterName,
                    amount: rewardCost,
                    betType: 'points'
                });
            }
        }
    }
    
    res.status(200).send('OK');
});

// Handle Bits (Cheer events)
app.post('/webhook/bits', (req, res) => {
    if (!verifySignature(req, req.body)) {
        return res.status(403).send('Invalid signature');
    }
    
    const messageType = req.headers['twitch-eventsub-message-type'];
    
    if (messageType === 'webhook_callback_verification') {
        return res.status(200).send(req.body.challenge);
    }
    
    if (messageType === 'notification') {
        const event = req.body.event;
        const username = event.user_name || event.user_login;
        const bits = event.bits || 0;
        const message = event.message || '';
        
        console.log(`Bits: ${username} cheered ${bits} bits`);
        
        // Fetch user info and join race with bits buff
        fetchTwitchUserInfo(username).then(userInfo => {
            broadcastToOverlays({
                type: 'bits-join',
                username,
                userId: userInfo?.id || null,
                displayName: userInfo?.displayName || username,
                profilePictureUrl: userInfo?.profilePictureUrl || null,
                amount: bits,
                buffType: 'bits',
                message
            });
        }).catch(() => {
            broadcastToOverlays({
                type: 'bits-join',
                username,
                userId: null,
                displayName: username,
                profilePictureUrl: null,
                amount: bits,
                buffType: 'bits',
                message
            });
        });
        
        // Check if message contains bet
        const betMatch = message.match(/bet\s+(\w+)/i);
        if (betMatch) {
            broadcastToOverlays({
                type: 'bits-bet',
                username,
                critterName: betMatch[1],
                amount: bits,
                betType: 'bits'
            });
        }
    }
    
    res.status(200).send('OK');
});

// Handle Subscriptions
app.post('/webhook/subscription', (req, res) => {
    if (!verifySignature(req, req.body)) {
        return res.status(403).send('Invalid signature');
    }
    
    const messageType = req.headers['twitch-eventsub-message-type'];
    
    if (messageType === 'webhook_callback_verification') {
        return res.status(200).send(req.body.challenge);
    }
    
    if (messageType === 'notification') {
        const event = req.body.event;
        const username = event.user_name || event.user_login;
        const tier = event.tier || '1000'; // 1000, 2000, or 3000
        const isGift = event.is_gift || false;
        const cumulativeMonths = event.cumulative_months || 1;
        
        console.log(`Subscription: ${username} ${isGift ? 'gifted' : 'subscribed'} tier ${tier}`);
        
        // Fetch user info and join race with sub buff
        fetchTwitchUserInfo(username).then(userInfo => {
            broadcastToOverlays({
                type: 'subscription-join',
                username,
                userId: userInfo?.id || null,
                displayName: userInfo?.displayName || username,
                profilePictureUrl: userInfo?.profilePictureUrl || null,
                tier: parseInt(tier),
                isGift,
                cumulativeMonths,
                buffType: 'sub'
            });
        }).catch(() => {
            broadcastToOverlays({
                type: 'subscription-join',
                username,
                userId: null,
                displayName: username,
                profilePictureUrl: null,
                tier: parseInt(tier),
                isGift,
                cumulativeMonths,
                buffType: 'sub'
            });
        });
    }
    
    res.status(200).send('OK');
});

// Endpoint to fetch Twitch user info (for manual joins)
app.get('/api/user/:username', async (req, res) => {
    const username = req.params.username;
    const userInfo = await fetchTwitchUserInfo(username);
    if (userInfo) {
        res.json(userInfo);
    } else {
        res.status(404).json({ error: 'User not found' });
    }
});

// Manual trigger endpoints (for testing or admin control)
app.post('/trigger/start', (req, res) => {
    const countdown = req.body.countdown || 5;
    broadcastToOverlays({
        type: 'start-race',
        countdown
    });
    res.json({ success: true, message: 'Race start triggered' });
});

app.post('/trigger/reset', (req, res) => {
    broadcastToOverlays({
        type: 'reset-race'
    });
    res.json({ success: true, message: 'Race reset triggered' });
});

// Chat command endpoint - for chatbot integration (!addracer command)
// Supports both GET (for Nightbot) and POST (for other chatbots)
app.all('/api/chat-command', async (req, res) => {
    try {
        // Support both GET (query params) and POST (body)
        const params = req.method === 'GET' ? req.query : req.body;
        const { command, racerName, username, isMod = false, isBroadcaster = false, apiKey } = params;
        
        // Convert string booleans from query params
        const isModBool = isMod === 'true' || isMod === true || (isMod === '1');
        const isBroadcasterBool = isBroadcaster === 'true' || isBroadcaster === true || (isBroadcaster === '1');
        
        // Verify API key if provided (optional security)
        const EXPECTED_API_KEY = process.env.CHATBOT_API_KEY;
        if (EXPECTED_API_KEY && apiKey !== EXPECTED_API_KEY) {
            return res.status(401).json({ 
                success: false, 
                message: 'Invalid API key' 
            });
        }
        
        // Parse command
        if (command === 'addracer' || command === '!addracer') {
            if (!racerName || typeof racerName !== 'string' || racerName.trim().length === 0) {
                return res.status(400).json({ 
                    success: false, 
                    message: 'Racer name is required' 
                });
            }
            
            // Check permissions (broadcaster or mod only)
            if (!isBroadcasterBool && !isModBool) {
                // If not provided, check via Twitch API
                const permissions = await checkUserPermissions(username);
                if (!permissions.isBroadcaster && !permissions.isMod) {
                    return res.status(403).json({ 
                        success: false, 
                        message: 'Only broadcaster or moderators can add racers' 
                    });
                }
            }
            
            const sanitizedName = racerName.trim().substring(0, 50);
            
            // Fetch user info for the racer
            const userInfo = await fetchTwitchUserInfo(sanitizedName);
            
            // Add racer to the race
            broadcastToOverlays({
                type: 'manual-join',
                username: sanitizedName,
                userId: userInfo?.id || null,
                displayName: userInfo?.displayName || sanitizedName,
                profilePictureUrl: userInfo?.profilePictureUrl || null,
                buffType: null, // No buff for manually added racers
                addedBy: username
            });
            
            console.log(`Chat command: ${username} added racer "${sanitizedName}"`);
            
            return res.json({ 
                success: true, 
                message: `Racer "${sanitizedName}" added to the race!`,
                racerName: sanitizedName
            });
        }
        
        return res.status(400).json({ 
            success: false, 
            message: 'Unknown command' 
        });
    } catch (error) {
        console.error('Error processing chat command:', error);
        return res.status(500).json({ 
            success: false, 
            message: 'Internal server error' 
        });
    }
});

app.get('/stats', (req, res) => {
    res.json({
        connectedClients: overlayClients.size,
        uptime: process.uptime()
    });
});

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
});

// --- DATA PERSISTENCE ---
const RANKINGS_FILE = path.join(__dirname, 'data', 'rankings.json');

// Ensure data directory exists
async function ensureDataDirectory() {
    const dataDir = path.join(__dirname, 'data');
    try {
        await fs.mkdir(dataDir, { recursive: true });
    } catch (error) {
        console.error('Error creating data directory:', error);
    }
}

// Load rankings from file
async function loadRankings() {
    try {
        await ensureDataDirectory();
        const data = await fs.readFile(RANKINGS_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        if (error.code === 'ENOENT') {
            // File doesn't exist yet, return empty object
            return {};
        }
        console.error('Error loading rankings:', error);
        return {};
    }
}

// Save rankings to file
async function saveRankings(rankings) {
    try {
        await ensureDataDirectory();
        await fs.writeFile(RANKINGS_FILE, JSON.stringify(rankings, null, 2), 'utf8');
        return true;
    } catch (error) {
        console.error('Error saving rankings:', error);
        return false;
    }
}

// In-memory cache for rankings
let rankingsCache = {};
let rankingsLoaded = false;

// Load rankings on server start
loadRankings().then(rankings => {
    rankingsCache = rankings;
    rankingsLoaded = true;
    console.log(`Loaded ${Object.keys(rankings).length} user rankings from disk`);
}).catch(error => {
    console.error('Failed to load rankings on startup:', error);
});

// API: Get rankings
app.get('/api/rankings', async (req, res) => {
    try {
        if (!rankingsLoaded) {
            rankingsCache = await loadRankings();
            rankingsLoaded = true;
        }
        res.json(rankingsCache);
    } catch (error) {
        console.error('Error getting rankings:', error);
        res.status(500).json({ error: 'Failed to get rankings' });
    }
});

// API: Update user stats
app.post('/api/rankings/update', async (req, res) => {
    try {
        const { username, stats } = req.body;
        
        if (!username || !stats) {
            return res.status(400).json({ error: 'Username and stats required' });
        }
        
        // Load fresh data
        if (!rankingsLoaded) {
            rankingsCache = await loadRankings();
            rankingsLoaded = true;
        }
        
        // Update or create user stats
        if (!rankingsCache[username]) {
            rankingsCache[username] = {
                races: 0,
                wins: 0,
                totalBets: 0,
                totalWinnings: 0,
                totalSpent: 0,
                lastUpdated: new Date().toISOString()
            };
        }
        
        // Merge new stats
        const userStats = rankingsCache[username];
        if (stats.races !== undefined) userStats.races = stats.races;
        if (stats.wins !== undefined) userStats.wins = stats.wins;
        if (stats.totalBets !== undefined) userStats.totalBets = stats.totalBets;
        if (stats.totalWinnings !== undefined) userStats.totalWinnings = stats.totalWinnings;
        if (stats.totalSpent !== undefined) userStats.totalSpent = stats.totalSpent;
        userStats.lastUpdated = new Date().toISOString();
        
        // Save to file
        await saveRankings(rankingsCache);
        
        // Broadcast update to all connected overlays
        broadcastToOverlays({
            type: 'rankings-updated',
            rankings: rankingsCache
        });
        
        res.json({ success: true, stats: userStats });
    } catch (error) {
        console.error('Error updating rankings:', error);
        res.status(500).json({ error: 'Failed to update rankings' });
    }
});

// API: Export rankings (backup)
app.get('/api/rankings/export', async (req, res) => {
    try {
        if (!rankingsLoaded) {
            rankingsCache = await loadRankings();
            rankingsLoaded = true;
        }
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', 'attachment; filename=rankings-backup.json');
        res.json(rankingsCache);
    } catch (error) {
        console.error('Error exporting rankings:', error);
        res.status(500).json({ error: 'Failed to export rankings' });
    }
});

// API: Import rankings (restore)
app.post('/api/rankings/import', async (req, res) => {
    try {
        const rankings = req.body;
        
        if (!rankings || typeof rankings !== 'object') {
            return res.status(400).json({ error: 'Invalid rankings data' });
        }
        
        rankingsCache = rankings;
        await saveRankings(rankingsCache);
        
        // Broadcast update
        broadcastToOverlays({
            type: 'rankings-updated',
            rankings: rankingsCache
        });
        
        res.json({ success: true, message: `Imported ${Object.keys(rankings).length} user rankings` });
    } catch (error) {
        console.error('Error importing rankings:', error);
        res.status(500).json({ error: 'Failed to import rankings' });
    }
});

server.listen(PORT, () => {
    console.log(`Critter Rush server running on port ${PORT}`);
    console.log(`WebSocket server ready for overlay connections`);
}).on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use!`);
        console.error(`💡 Try one of these solutions:`);
        console.error(`   1. Kill the process using port ${PORT}:`);
        console.error(`      Windows: netstat -ano | findstr :${PORT} (then taskkill /PID <PID> /F)`);
        console.error(`      Mac/Linux: lsof -ti:${PORT} | xargs kill`);
        console.error(`   2. Change the port in your .env file: PORT=3001`);
        process.exit(1);
    } else {
        console.error('Server error:', err);
        process.exit(1);
    }
});

// Helper function to fetch Twitch user info (profile picture, etc.)
async function fetchTwitchUserInfo(username) {
    if (!TWITCH_CLIENT_ID || !TWITCH_CLIENT_SECRET) {
        return null;
    }
    
    try {
        // Get app access token
        const tokenResponse = await axios.post('https://id.twitch.tv/oauth2/token', null, {
            params: {
                client_id: TWITCH_CLIENT_ID,
                client_secret: TWITCH_CLIENT_SECRET,
                grant_type: 'client_credentials'
            }
        });
        
        const accessToken = tokenResponse.data.access_token;
        
        // Fetch user info from Twitch API
        const userResponse = await axios.get('https://api.twitch.tv/helix/users', {
            params: {
                login: username.toLowerCase()
            },
            headers: {
                'Client-ID': TWITCH_CLIENT_ID,
                'Authorization': `Bearer ${accessToken}`
            }
        });
        
        if (userResponse.data.data && userResponse.data.data.length > 0) {
            const user = userResponse.data.data[0];
            return {
                id: user.id,
                username: user.login,
                displayName: user.display_name,
                profilePictureUrl: user.profile_image_url,
                avatarUrl: user.profile_image_url // alias for clarity
            };
        }
        
        return null;
    } catch (error) {
        console.error(`Error fetching user info for ${username}:`, error.response?.data || error.message);
        return null;
    }
}

// Check if user is broadcaster or moderator (requires user access token, not app token)
// For chatbot integration, we'll use a simple API key check or trust the chatbot's verification
async function checkUserPermissions(username) {
    if (!BROADCASTER_ID) {
        return { isBroadcaster: false, isMod: false };
    }
    
    try {
        // Get app access token
        const tokenResponse = await axios.post('https://id.twitch.tv/oauth2/token', null, {
            params: {
                client_id: TWITCH_CLIENT_ID,
                client_secret: TWITCH_CLIENT_SECRET,
                grant_type: 'client_credentials'
            }
        });
        
        const accessToken = tokenResponse.data.access_token;
        
        // Get broadcaster username
        const broadcasterResponse = await axios.get('https://api.twitch.tv/helix/users', {
            params: {
                id: BROADCASTER_ID
            },
            headers: {
                'Client-ID': TWITCH_CLIENT_ID,
                'Authorization': `Bearer ${accessToken}`
            }
        });
        
        const broadcasterUsername = broadcasterResponse.data.data?.[0]?.login?.toLowerCase();
        const requestedUsername = username.toLowerCase();
        
        // Check if user is broadcaster
        const isBroadcaster = broadcasterUsername === requestedUsername;
        
        // For mod checking, we would need user token with mod permissions
        // For now, we'll trust that the chatbot has verified permissions
        // In production, you'd want to use Twitch API with user token to check mod status
        
        return { isBroadcaster, isMod: false }; // Mod check requires user token
    } catch (error) {
        console.error(`Error checking permissions for ${username}:`, error.response?.data || error.message);
        return { isBroadcaster: false, isMod: false };
    }
}

// Helper function to subscribe to Twitch EventSub (call this after server starts)
async function subscribeToEvents() {
    if (!TWITCH_CLIENT_ID || !TWITCH_CLIENT_SECRET || !BROADCASTER_ID) {
        console.warn('Missing Twitch credentials. Skipping EventSub subscription.');
        return;
    }
    
    try {
        // Get app access token
        const tokenResponse = await axios.post('https://id.twitch.tv/oauth2/token', null, {
            params: {
                client_id: TWITCH_CLIENT_ID,
                client_secret: TWITCH_CLIENT_SECRET,
                grant_type: 'client_credentials'
            }
        });
        
        const accessToken = tokenResponse.data.access_token;
        const baseUrl = process.env.WEBHOOK_URL || `http://localhost:${PORT}`;
        
        // Subscribe to channel point redemptions
        await axios.post('https://api.twitch.tv/helix/eventsub/subscriptions', {
            type: 'channel.channel_points_custom_reward_redemption.add',
            version: '1',
            condition: {
                broadcaster_user_id: BROADCASTER_ID
            },
            transport: {
                method: 'webhook',
                callback: `${baseUrl}/webhook/channel-points`,
                secret: TWITCH_WEBHOOK_SECRET
            }
        }, {
            headers: {
                'Client-ID': TWITCH_CLIENT_ID,
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });
        
        console.log('Subscribed to Channel Point redemptions');
        
        // Subscribe to bits events
        await axios.post('https://api.twitch.tv/helix/eventsub/subscriptions', {
            type: 'channel.cheer',
            version: '1',
            condition: {
                broadcaster_user_id: BROADCASTER_ID
            },
            transport: {
                method: 'webhook',
                callback: `${baseUrl}/webhook/bits`,
                secret: TWITCH_WEBHOOK_SECRET
            }
        }, {
            headers: {
                'Client-ID': TWITCH_CLIENT_ID,
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });
        
        console.log('Subscribed to Bits events');
        
        // Subscribe to subscription events
        await axios.post('https://api.twitch.tv/helix/eventsub/subscriptions', {
            type: 'channel.subscribe',
            version: '1',
            condition: {
                broadcaster_user_id: BROADCASTER_ID
            },
            transport: {
                method: 'webhook',
                callback: `${baseUrl}/webhook/subscription`,
                secret: TWITCH_WEBHOOK_SECRET
            }
        }, {
            headers: {
                'Client-ID': TWITCH_CLIENT_ID,
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });
        
        console.log('Subscribed to Subscription events');
        
    } catch (error) {
        console.error('Error subscribing to Twitch events:', error.response?.data || error.message);
    }
}

// Subscribe to events when server starts (optional, can be done manually)
if (process.env.AUTO_SUBSCRIBE === 'true') {
    setTimeout(subscribeToEvents, 2000);
}

module.exports = { app, server, broadcastToOverlays };

