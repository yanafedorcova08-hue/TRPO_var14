
const requests = new Map();

const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 100;

function rateLimit(req, res, next) {
    const ip = req.ip;
    const now = Date.now();

    let userRequests = requests.get(ip);

    if (!userRequests || now - userRequests.startTime > WINDOW_MS) {
        userRequests = {
            startTime: now,
            count: 0
        };
    }

    userRequests.count++;
    requests.set(ip, userRequests);

    if (userRequests.count > MAX_REQUESTS) {
        return res.status(429).json({
            error: {
                code: 'TOO_MANY_REQUESTS',
                message: 'Превышено допустимое количество запросов. Повторите попытку позже.'
            }
        });
    }

    next();
}

module.exports = rateLimit;
