
require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const {
    generatePhysicsParams,
    checkStage,
    generatePhysics2Params,
    checkPhysics2Stage
} = require('./levelEngine');

const app = express();

// ---------- CORS & Middleware ----------

const allowedOrigins = [
    'https://stemquestfrontend.vercel.app',
    'http://localhost:5500',
    'http://127.0.0.1:5500'
];

const corsOptions = {
    origin: function (origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    optionsSuccessStatus: 204
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

app.use(express.json());


// ---------- MongoDB Connection ----------

let dbConnectionPromise = null;

async function connectDB() {
    if (mongoose.connection.readyState === 1) {
        return;
    }

    if (!process.env.MONGO_URI) {
        throw new Error('MONGO_URI is not configured');
    }

    if (!dbConnectionPromise) {
        dbConnectionPromise = mongoose.connect(process.env.MONGO_URI)
            .catch(error => {
                dbConnectionPromise = null;
                throw error;
            });
    }

    await dbConnectionPromise;
}

// Connect to MongoDB before processing API requests.
app.use(async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (error) {
        console.error('MongoDB connection error:', error.message);
        res.status(503).json({
            error: 'Database unavailable'
        });
    }
});

// ---------- Models ----------

const User = mongoose.model('User', new mongoose.Schema({
    username: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    passwordHash: {
        type: String,
        required: true
    }
}, { timestamps: true }));

const progressSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    world: {
        type: String,
        required: true
    },
    level: {
        type: Number,
        required: true
    },
    status: {
        type: String,
        default: 'unlocked'
    },
    stars: {
        type: Number,
        default: 0
    },
    bestMastery: {
        type: Number,
        default: 0
    },
    attempts: {
        type: Number,
        default: 0
    }
}, { timestamps: true });

progressSchema.index(
    { userId: 1, world: 1, level: 1 },
    { unique: true }
);

const Progress = mongoose.model('Progress', progressSchema);

// ---------- Level Engine ----------

const LevelSession = mongoose.model(
    'LevelSession',
    new mongoose.Schema({
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true
        },
        world: String,
        level: Number,
        params: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },
        stages: {
            gravity: { type: Boolean, default: false },
            force: { type: Boolean, default: false },
            friction: { type: Boolean, default: false },
            induction: { type: Boolean, default: false },
            transformer: { type: Boolean, default: false },
            lift: { type: Boolean, default: false }
        },
        attempts: {
            type: Number,
            default: 0
        },
        gameplayDone: {
            type: Boolean,
            default: false
        },
        quizDone: {
            type: Boolean,
            default: false
        }
    }, { timestamps: true })
);

const Attempt = mongoose.model(
    'Attempt',
    new mongoose.Schema({
        sessionId: mongoose.Schema.Types.ObjectId,
        userId: mongoose.Schema.Types.ObjectId,
        world: String,
        level: Number,
        stage: String,
        answer: Number,
        force: Number,
        accel: Number,
        tArrive: Number,
        result: String,
        errorType: String,
        hintsUsed: Number
    }, { timestamps: true })
);

// ---------- Error Handler Helper ----------

const h = fn => (req, res) => fn(req, res).catch(error => {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
});

// ---------- Quiz Questions ----------

const QUIZ = {
    'physics-1': [
        {
            q: 'Force, mass aur acceleration ka sahi rishta kya hai?',
            options: [
                'F = m + a',
                'F = m × a',
                'F = m / a',
                'F = a / m'
            ],
            answer: 1,
            why: 'Newton ke 2nd law ke mutabiq F = m × a.'
        },
        {
            q: 'Acceleration wohi rahe aur mass double ho jaye, to force?',
            options: ['Aadhi', 'Wohi', 'Double', 'Chaar guna'],
            answer: 2,
            why: 'F mass ke seedhe proportional hai.'
        },
        {
            q: 'Force wohi rahe aur mass double ho jaye, to acceleration?',
            options: ['Double', 'Aadhi', 'Wohi', 'Zero'],
            answer: 1,
            why: 'a = F / m, mass barhne se acceleration kam hoti hai.'
        },
        {
            q: 'Rest se chalne wali cart ka distance d = ½at² hai. Time double ho (a wohi) to distance?',
            options: ['Double', 'Aadhi', 'Chaar guna', 'Wohi'],
            answer: 2,
            why: 't ka square aata hai, 2² = 4.'
        },
        {
            q: 'Force ka SI unit kya hai?',
            options: ['Joule', 'Watt', 'Newton', 'Pascal'],
            answer: 2,
            why: 'Force ka unit Newton (N) hai.'
        }
    ],

    'physics-2': [
        {
            q: 'Magnet ke paas coil ka magnetic flux Φ = B × A hai. Induced emf ka formula kya hai?',
            options: [
                'emf = N × ΔΦ / Δt',
                'emf = N × Δt / ΔΦ',
                'emf = B + A',
                'emf = N / B'
            ],
            answer: 0,
            why: 'Faraday ke law mein turns N aur flux tabdeeli per time, emf dete hain: emf = N × ΔΦ / Δt.'
        },
        {
            q: 'Agar coil ke turns double hon aur baqi values same rahen, induced emf?',
            options: ['Aadhi', 'Double', 'Wohi', 'Zero'],
            answer: 1,
            why: 'emf turns N ke seedhe proportional hai.'
        },
        {
            q: 'Transformer turns ka sahi ratio kaunsa hai?',
            options: [
                'Vs / Vp = Ns / Np',
                'Vs × Vp = Ns × Np',
                'Vs / Vp = Np / Ns',
                'Vs = Vp + Ns'
            ],
            answer: 0,
            why: 'Ideal transformer ke liye voltage ratio turns ratio ke barabar hota hai.'
        },
        {
            q: 'Current-carrying conductor par magnetic force ka formula kya hai?',
            options: [
                'F = B × I × L',
                'F = m × g',
                'F = μ × N',
                'F = V × I'
            ],
            answer: 0,
            why: 'Conductor aur magnetic field perpendicular hon to F = B × I × L.'
        },
        {
            q: 'Lift ka load mass 30 kg hai aur g = 9.8 m/s². Weight W kitna hai?',
            options: ['30 N', '98 N', '294 N', '3000 N'],
            answer: 2,
            why: 'Weight W = m × g = 30 × 9.8 = 294 N.'
        }
    ]
};

// ---------- Authentication Helpers ----------

function makeToken(user) {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET is not configured');
    }

    return jwt.sign(
        {
            id: user._id,
            username: user.username
        },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
    );
}

function auth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ')
        ? header.slice(7)
        : null;

    if (!token) {
        return res.status(401).json({
            error: 'Token missing'
        });
    }

    try {
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        next();
    } catch {
        res.status(401).json({
            error: 'Invalid or expired token'
        });
    }
}

// ---------- Health Check ----------

app.get('/health', (req, res) => {
    res.json({ ok: true });
});

// ---------- Authentication Routes ----------

app.post('/auth/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;

        if (!username || !email || !password) {
            return res.status(400).json({
                error: 'Sab fields zaroori hain'
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                error: 'Password kam az kam 6 characters ka ho'
            });
        }

        const exists = await User.findOne({
            $or: [
                { username },
                { email: email.toLowerCase() }
            ]
        });

        if (exists) {
            return res.status(409).json({
                error: 'Username ya email pehle se Majood hai'
            });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const user = await User.create({
            username,
            email,
            passwordHash
        });

        // Physics level 1 unlocked.
        await Progress.create({
            userId: user._id,
            world: 'physics',
            level: 1,
            status: 'unlocked'
        });

        res.status(201).json({
            token: makeToken(user),
            username: user.username
        });

    } catch (error) {
        console.error(error);

        if (error.code === 11000) {
            return res.status(409).json({
                error: 'Username ya email pehle se Majood hai'
            });
        }

        res.status(500).json({
            error: 'Server error'
        });
    }
});

app.post('/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({
            email: (email || '').toLowerCase()
        });

        if (!user) {
            return res.status(401).json({
                error: 'Email ya password galat hai'
            });
        }

        const ok = await bcrypt.compare(
            password || '',
            user.passwordHash
        );

        if (!ok) {
            return res.status(401).json({
                error: 'Email ya password galat hai'
            });
        }

        res.json({
            token: makeToken(user),
            username: user.username
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: 'Server error'
        });
    }
});

// ---------- Progress Route ----------

app.get('/progress', auth, h(async (req, res) => {
    const rows = await Progress.find({
        userId: req.user.id
    });

    res.json(rows);
}));

// ---------- Start Level ----------

app.post('/level/start', auth, h(async (req, res) => {
    const { world, level } = req.body;

    if (world !== 'physics' || ![1, 2].includes(Number(level))) {
        return res.status(404).json({
            error: 'Ye level abhi available nahi'
        });
    }

    if (Number(level) === 2) {
        const generated = generatePhysics2Params();

        const params = {
            ...generated.public,
            _inductionTurns: generated.private.inductionTurns,
            _transformerTurns: generated.private.transformerTurns
        };

        const s = await LevelSession.create({
            userId: req.user.id,
            world,
            level: 2,
            params
        });

        return res.json({
            sessionId: s._id,
            params: generated.public
        });
    }

    const generated = generatePhysicsParams();

    const params = {
        ...generated.public,
        _gravityTarget: generated.private.gravityTarget
    };

    const s = await LevelSession.create({
        userId: req.user.id,
        world,
        level,
        params
    });

    res.json({
        sessionId: s._id,
        params: generated.public
    });
}));

// ---------- Submit Gameplay Stage ----------

app.post('/level/submit', auth, h(async (req, res) => {
    const {
        sessionId,
        stage = 'force',
        answer,
        force,
        hintsUsed = 0
    } = req.body;

    const value = Number(answer ?? force);

    const validStages = [
        'gravity',
        'force',
        'friction',
        'induction',
        'transformer',
        'lift'
    ];

    if (!validStages.includes(stage)) {
        return res.status(400).json({
            error: 'Stage galat hai'
        });
    }

    if (!Number.isFinite(value) || value <= 0 || value >= 100000) {
        return res.status(400).json({
            error: 'Answer sahi number hona chahiye'
        });
    }

    const s = await LevelSession.findOne({
        _id: sessionId,
        userId: req.user.id
    });

    if (!s) {
        return res.status(404).json({
            error: 'Session nahi mila'
        });
    }

    const params = s.params.toObject
        ? s.params.toObject()
        : s.params;

    const out = Number(s.level) === 2
        ? checkPhysics2Stage(params, stage, value)
        : checkStage(params, stage, value);

    if (!out) {
        return res.status(400).json({
            error: 'Stage galat hai'
        });
    }

    s.attempts += 1;

    if (out.result === 'success') {
        s.set(`stages.${stage}`, true);
    }

    const requiredStages = Number(s.level) === 2
        ? ['induction', 'transformer', 'lift']
        : ['gravity', 'force', 'friction'];

    s.gameplayDone = requiredStages.every(key =>
        s.get(`stages.${key}`)
    );

    await s.save();

    await Attempt.create({
        sessionId: s._id,
        userId: s.userId,
        world: s.world,
        level: s.level,
        stage,
        answer: value,
        ...(stage === 'force' ? { force: value } : {}),
        ...out,
        hintsUsed: Number(hintsUsed) || 0
    });

    res.json(out);
}));

// ---------- Get Quiz ----------

app.get('/quiz/:sid', auth, h(async (req, res) => {
    const s = await LevelSession.findOne({
        _id: req.params.sid,
        userId: req.user.id
    });

    if (!s || !s.gameplayDone) {
        return res.status(403).json({
            error: 'Pehle level clear karo'
        });
    }

    const bank = QUIZ[`${s.world}-${s.level}`];

    if (!bank) {
        return res.status(404).json({
            error: 'Quiz available nahi'
        });
    }

    const questions = bank.map(({ q, options }) => ({
        q,
        options
    }));

    res.json({
        questions,
        world: s.world,
        level: s.level
    });
}));

// ---------- Submit Quiz ----------

app.post('/quiz/submit', auth, h(async (req, res) => {
    const { sessionId, answers } = req.body;

    const s = await LevelSession.findOne({
        _id: sessionId,
        userId: req.user.id
    });

    if (!s || !s.gameplayDone) {
        return res.status(403).json({
            error: 'Pehle level clear karo'
        });
    }

    if (s.quizDone) {
        return res.status(409).json({
            error: 'Quiz pehle hi submit ho chuka hai'
        });
    }

    const bank = QUIZ[`${s.world}-${s.level}`];

    if (!bank) {
        return res.status(404).json({
            error: 'Quiz available nahi'
        });
    }

    const ans = Array.isArray(answers) ? answers : [];

    let correct = 0;

    const review = bank.map((q, i) => {
        const ok = ans[i] === q.answer;

        if (ok) {
            correct++;
        }

        return {
            correct: q.answer,
            yours: ans[i] ?? null,
            ok,
            why: q.why
        };
    });

    const quizScore = correct / bank.length;

    const gameplayScore = Math.max(
        0,
        1 - 0.25 * (s.attempts - 1)
    );

    const mastery = Math.round(
        (0.5 * gameplayScore + 0.5 * quizScore) * 100
    ) / 100;

    const passed = quizScore >= 0.6;

    const stars = !passed
        ? 0
        : mastery >= 0.85
            ? 3
            : mastery >= 0.65
                ? 2
                : 1;

    s.quizDone = true;
    await s.save();

    const update = {
        $max: {
            stars,
            bestMastery: mastery
        },
        $inc: {
            attempts: s.attempts
        }
    };

    if (passed) {
        update.$set = {
            status: 'completed'
        };
    }

    await Progress.findOneAndUpdate(
        {
            userId: s.userId,
            world: s.world,
            level: s.level
        },
        update,
        { upsert: true }
    );

    res.json({
        correct,
        total: bank.length,
        quizScore,
        gameplayScore,
        mastery,
        passed,
        stars,
        review
    });
}));

// ---------- Vercel Export ----------

module.exports = app;
