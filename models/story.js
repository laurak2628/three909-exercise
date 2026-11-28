
const mongoose = require("mongoose");

//define the character details stored with each story
const characterSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    pronouns: {
        type: String,
        required: true,
        enum: ["she", "he", "they"]
    },
    hairColour: {
        type: String,
        required: true
    },
    hairStyle: {
        type: String,
        required: true
    },
    hairLength: {
        type: String,
        required: true
    },
    eyeColour: {
        type: String,
        required: true
    },
    clothing: {
        type: String,
        required: true
    }
}, {
    _id: false
});

//define the structure and validation rules for generated stories
const storySchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    },

    title: {
        type: String,
        required: true,
        trim: true
    },

    genre: {
        type: String,
        required: true,
        enum: ["romance", "mystery", "dystopian", "fantasy"]
    },

    setting: {
        type: String,
        required: true,
        trim: true
    },

    character: {
        type: characterSchema,
        required: true
    },

    paragraphs: {
        type: [String],
        required: true
    }
}, {
    timestamps: true
});

//create and export the Story model
module.exports = mongoose.model("story", storySchema);
