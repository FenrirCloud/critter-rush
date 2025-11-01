// Configuration example file
// Copy this to config.js and update with your values

module.exports = {
    // Twitch API Credentials
    twitch: {
        clientId: 'your_client_id_here',
        clientSecret: 'your_client_secret_here',
        broadcasterId: 'your_twitch_user_id_here',
        webhookSecret: 'your_random_secret_string_here'
    },
    
    // Server configuration
    server: {
        port: 3000,
        webhookUrl: 'http://localhost:3000', // Use ngrok URL for local dev
        autoSubscribe: false
    },
    
    // WebSocket configuration for overlay
    websocket: {
        url: 'ws://localhost:3000' // Update to wss://your-domain.com for production
    },
    
    // Game settings
    game: {
        defaultCountdown: 5, // seconds
        autoResetDelay: 10000, // milliseconds after race ends
        minRacers: 1 // minimum critters needed to start
    },
    
    // Buff multipliers
    buffs: {
        sub: 1.5,
        bits: 1.25,
        points: 1.1
    },
    
    // Payout multipliers
    payouts: {
        sub: 2.5,
        bits: 2.0,
        points: 1.5
    }
};

