
const mongoose = require("mongoose");

//define the structure and validation rules for user accounts
const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: [true, "Username is required."],
        trim: true,
        minlength: [3, "Username must be at least 3 characters."],
        unique: true
    },

    email: {
        type: String,
        required: [true, "Email is required."],
        trim: true,
        lowercase: true,
        match: [/^\S+@\S+\.\S+$/, "Please enter a valid email address."],
        unique: true
    },

    passwordHash: {
        type: String,
        required: [true, "Password is required."]
    },

    role: {
        type: String,
        enum: ["user", "admin"],
        default: "user"
    }
}, {
    timestamps: true
});

//create and export the User model
module.exports = mongoose.model("user", userSchema);
