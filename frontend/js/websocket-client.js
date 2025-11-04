// WebSocket client for connecting to Critter Rush server
// Add this to overlay.html if using the server

(function() {
    'use strict';
    
    // Update this URL to match your server (or set via window.WS_URL before loading)
    const WS_URL = window.WS_URL || 'ws://localhost:3000';
    let ws = null;
    let reconnectAttempts = 0;
    const MAX_RECONNECT_ATTEMPTS = 5;
    
    function connect() {
        try {
            ws = new WebSocket(WS_URL);
            
            ws.onopen = () => {
                console.log('✅ Connected to Critter Rush server');
                reconnectAttempts = 0;
            };
            
            ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    handleServerMessage(data);
                } catch (error) {
                    console.error('Error parsing server message:', error);
                }
            };
            
            ws.onerror = (error) => {
                console.error('WebSocket error:', error);
            };
            
            ws.onclose = () => {
                console.log('Disconnected from server');
                attemptReconnect();
            };
            
        } catch (error) {
            console.error('WebSocket connection failed:', error);
            attemptReconnect();
        }
    }
    
    function attemptReconnect() {
        if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
            reconnectAttempts++;
            const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), 30000);
            console.log(`Attempting to reconnect in ${delay}ms... (${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`);
            setTimeout(connect, delay);
        } else {
            console.error('Max reconnection attempts reached. Please refresh the page.');
        }
    }
    
    function handleServerMessage(data) {
        if (!window.critterRush) {
            console.warn('Critter Rush API not ready yet');
            return;
        }
        
        switch (data.type) {
            case 'channel-points-join':
                window.critterRush.join(
                    data.username, 
                    'points', 
                    data.userId, 
                    data.profilePictureUrl, 
                    data.displayName
                );
                break;
                
            case 'channel-points-bet':
                window.critterRush.bet(data.username, data.critterName, data.amount, 'points');
                break;
                
            case 'bits-join':
                window.critterRush.join(
                    data.username, 
                    'bits', 
                    data.userId, 
                    data.profilePictureUrl, 
                    data.displayName
                );
                if (data.message) {
                    const betMatch = data.message.match(/bet\s+(\w+)/i);
                    if (betMatch) {
                        window.critterRush.bet(data.username, betMatch[1], data.amount, 'bits');
                    }
                }
                break;
                
            case 'bits-bet':
                window.critterRush.bet(data.username, data.critterName, data.amount, 'bits');
                break;
                
            case 'subscription-join':
                window.critterRush.join(
                    data.username, 
                    'sub', 
                    data.userId, 
                    data.profilePictureUrl, 
                    data.displayName
                );
                break;
                
            case 'manual-join':
                // Manually added racer (via chat command)
                window.critterRush.join(
                    data.username, 
                    null, // No buff for manually added racers
                    data.userId, 
                    data.profilePictureUrl, 
                    data.displayName
                );
                break;
                
            case 'start-race':
                window.critterRush.start(data.countdown || 5);
                break;
                
            case 'reset-race':
                window.critterRush.reset();
                break;
                
            case 'rankings-updated':
                // Server sent updated rankings, reload leaderboard
                if (window.critterRush && window.critterRush.refreshRankings) {
                    window.critterRush.refreshRankings(data.rankings);
                }
                break;
                
            default:
                console.log('Unknown message type:', data.type);
        }
    }
    
    // Connect when page loads
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', connect);
    } else {
        connect();
    }
    
    // Export for manual control
    window.wsClient = {
        connect,
        disconnect: () => {
            if (ws) ws.close();
        },
        send: (data) => {
            if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify(data));
            }
        }
    };
})();

