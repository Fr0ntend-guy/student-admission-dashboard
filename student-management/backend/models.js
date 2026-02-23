const mongoose = require("mongoose");

// ─── USER ────────────────────────────────────────────────
// role: 'admin'   → manages all applications
// role: 'student' → can submit & view only their own application
const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, default: "student", enum: ["admin", "student"] },
  },
  { timestamps: true },
);

// ─── APPLICANT ───────────────────────────────────────────
const applicantSchema = new mongoose.Schema(
  {
    // Link to the student user who submitted
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Auto-generated: APP-2024-0001
    applicationNo: { type: String, unique: true },

    // Personal
    fullName: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    dateOfBirth: { type: Date, required: true },
    gender: { type: String, required: true, enum: ["Male", "Female", "Other"] },
    address: { type: String, required: true },

    // Academic
    appliedCourse: { type: String, required: true },
    department: { type: String, required: true },
    previousSchool: { type: String, required: true },
    percentage: { type: Number, required: true },
    passingYear: { type: Number, required: true },

    // Decision
    status: {
      type: String,
      default: "Pending",
      enum: ["Pending", "Approved", "Rejected", "Waitlist"],
    },
    remarks: { type: String, default: "" },
  },
  { timestamps: true },
);

// Auto-generate applicationNo on first save
applicantSchema.pre("save", async function (next) {
  if (this.applicationNo) return next();
  const count = await mongoose.model("Applicant").countDocuments();
  const year = new Date().getFullYear();
  this.applicationNo = `APP-${year}-${String(count + 1).padStart(4, "0")}`;
  next();
});

const User = mongoose.model("User", userSchema);
const Applicant = mongoose.model("Applicant", applicantSchema);

module.exports = { User, Applicant };
