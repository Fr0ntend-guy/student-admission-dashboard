const express  = require('express');
const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const cors     = require('cors');
require('dotenv').config();

const { User, Applicant }           = require('./models');
const { authMiddleware, adminOnly } = require('./middleware');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.log('❌ DB Error:', err));

// ═══════════════════════════════════════════════
//  AUTH
// ═══════════════════════════════════════════════

// Register — role defaults to 'student'; pass role:'admin' to make admin
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password, role } = req.body;

    const exists = await User.findOne({ $or: [{ email }, { username }] });
    if (exists) return res.status(400).json({ message: 'Email or username already taken' });

    const hashed = await bcrypt.hash(password, 10);
    // Only allow 'admin' or 'student' — default to student
    const safeRole = role === 'admin' ? 'admin' : 'student';
    await new User({ username, email, password: hashed, role: safeRole }).save();

    res.status(201).json({ message: 'Account created successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Login — returns token + role so frontend knows which dashboard to show
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(400).json({ message: 'Invalid credentials' });

    const token = jwt.sign(
      { userId: user._id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: { username: user.username, email: user.email, role: user.role }
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ═══════════════════════════════════════════════
//  STUDENT ROUTES  (authenticated, own data only)
// ═══════════════════════════════════════════════

// GET — student checks their own application status
app.get('/api/my-application', authMiddleware, async (req, res) => {
  try {
    const app = await Applicant.findOne({ userId: req.user.userId });
    if (!app) return res.status(404).json({ message: 'No application found' });
    res.json(app);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST — student submits their application (only one allowed per user)
app.post('/api/my-application', authMiddleware, async (req, res) => {
  try {
    const existing = await Applicant.findOne({ userId: req.user.userId });
    if (existing) {
      return res.status(400).json({ message: 'You have already submitted an application' });
    }

    const applicant = new Applicant({ ...req.body, userId: req.user.userId });
    await applicant.save();
    res.status(201).json({ message: 'Application submitted successfully!', applicant });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT — student edits their own application (only if still Pending)
app.put('/api/my-application', authMiddleware, async (req, res) => {
  try {
    const existing = await Applicant.findOne({ userId: req.user.userId });
    if (!existing) return res.status(404).json({ message: 'No application found' });
    if (existing.status !== 'Pending') {
      return res.status(400).json({ message: `Cannot edit — application is already ${existing.status}` });
    }

    // Prevent changing userId or applicationNo
    const { userId, applicationNo, ...safeData } = req.body;

    const updated = await Applicant.findByIdAndUpdate(
      existing._id, safeData, { new: true, runValidators: true }
    );
    res.json({ message: 'Application updated', applicant: updated });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ═══════════════════════════════════════════════
//  ADMIN ROUTES  (admin only)
// ═══════════════════════════════════════════════

// GET all applications with search + filter
app.get('/api/applications', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { search, status, course } = req.query;
    let query = {};

    if (search) {
      query.$or = [
        { fullName:      { $regex: search, $options: 'i' } },
        { email:         { $regex: search, $options: 'i' } },
        { applicationNo: { $regex: search, $options: 'i' } }
      ];
    }
    if (status) query.status = status;
    if (course) query.appliedCourse = course;

    const apps = await Applicant.find(query).populate('userId', 'username email').sort({ createdAt: -1 });
    res.json(apps);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET single application
app.get('/api/applications/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const app = await Applicant.findById(req.params.id).populate('userId', 'username email');
    if (!app) return res.status(404).json({ message: 'Application not found' });
    res.json(app);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PATCH — admin changes status + adds remarks
app.patch('/api/applications/:id/status', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { status, remarks } = req.body;
    const allowed = ['Pending', 'Approved', 'Rejected', 'Waitlist'];
    if (!allowed.includes(status)) return res.status(400).json({ message: 'Invalid status' });

    const app = await Applicant.findByIdAndUpdate(
      req.params.id,
      { status, remarks: remarks || '' },
      { new: true }
    );
    if (!app) return res.status(404).json({ message: 'Application not found' });
    res.json({ message: `Application ${status}`, applicant: app });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE — admin removes an application
app.delete('/api/applications/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const app = await Applicant.findByIdAndDelete(req.params.id);
    if (!app) return res.status(404).json({ message: 'Application not found' });
    res.json({ message: 'Application deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET stats (admin only)
app.get('/api/stats', authMiddleware, adminOnly, async (req, res) => {
  try {
    const [total, pending, approved, rejected, waitlist, byCourse] = await Promise.all([
      Applicant.countDocuments(),
      Applicant.countDocuments({ status: 'Pending' }),
      Applicant.countDocuments({ status: 'Approved' }),
      Applicant.countDocuments({ status: 'Rejected' }),
      Applicant.countDocuments({ status: 'Waitlist' }),
      Applicant.aggregate([{
        $group: {
          _id: '$appliedCourse',
          count:    { $sum: 1 },
          approved: { $sum: { $cond: [{ $eq: ['$status', 'Approved'] }, 1, 0] } }
        }
      }])
    ]);
    res.json({ total, pending, approved, rejected, waitlist, byCourse });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server on http://localhost:${PORT}`));