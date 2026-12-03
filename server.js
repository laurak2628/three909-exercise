require("dotenv").config();
const session = require("express-session");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("./models/user");
const Story = require("./models/story");
const express = require("express")
const path = require("path")
const nunjucks = require("nunjucks");
//use special charcters in title, character info and pargraph, needed a way make these  character to html entities so when placed in the 200 response they display correctly 
//found the lodash libaraby which has an escape function which so i dont manually have to make a list using escapeHTML 
//https://lodash.com/docs/4.18.1#escape
const _ = require("lodash");
const app = express();
const port = process.env.PORT || 3000;
const {
    pronounOptions,
    storyOpenings, 
    storyTitles
} = require("./data/storyData");

//configure nunjucks to work with express
nunjucks.configure(path.join(__dirname, "views"), {
    autoescape: true,
    express: app,
    watch: true
});

app.set("view engine", "njk");

//configure server-side sessions for user login
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        maxAge: 1000 * 60 * 60 * 24
    }
}));

// middleware used to parse the data for my character form 
app.use(express.urlencoded({ extended: true }));

// converts requesys sent as json to js to be reable through req.body
app.use(express.json());

//serving files needed, parse my character info and parse any reqest vodies sent as json
// creating a absolute path so express can serve all files form the public folder.
app.use(express.static(path.join(__dirname, "public"), {
    index: false
}));

//telling the server to installl files from node_modules & swiper to allow for my carosuel in the broswer 
app.use( "/swiper", express.static(path.join(__dirname, "node_modules", "swiper")));

//make the logged-in user's information available to all templates
app.use((req, res, next) => {
    res.locals.username = req.session.username;
    next();
});

//check whether the user is logged in before allowing access
function requireLogin(req, res, next) {
    if (!req.session.userId) {
        return res.redirect("/login");
    }

    next();
}

//check whether a logged-in user has the required role
function requireRole(...allowedRoles) {
    return (req, res, next) => {

        //check whether the user is logged in
        if (!req.session.userId) {
            return res.status(401).send("Please log in to access this page.");
        }

        //check whether the user's role is allowed
        if (!allowedRoles.includes(req.session.role)) {
            return res.status(403).send("You do not have permission to access this page.");
        }

        //allow the user to continue if they have permission
        next();
    };
}

//homepage route
app.get("/", (req, res) => {
    res.render("index", {
        username: req.session.username
    });
});

//display the how it works page
app.get("/how-it-works", (req, res) => {
    res.render("how-it-works", {
        username: req.session.username
    });
});

//display the registration page
app.get("/register", (req, res) => {
    res.render("register");
});

//display the login page
app.get("/login", (req, res) => {
    res.render("login");
});

//display the admin-only page
app.get("/admin", requireRole("admin"), (req, res) => {
    res.send("Welcome to the admin page!");
});

//process the login form and verify user credentials
app.post("/login", async (req, res, next) => {
    try {
        //get the submitted email and password
        const { email, password } = req.body;

        //check that both fields were provided
        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).send("Please enter your email and password.");
        }

        //find the registered user using their email
        const user = await User.findOne({
            email: email.trim().toLowerCase()
        });

        //check whether the user exists and the password matches
        if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
            return res.status(401).send("Incorrect email or password.");
        }

        //create a new session after successful login
        req.session.regenerate((error) => {
            if (error) {
                return next(error);
            }

            //store the user's information in the session
            req.session.userId = user._id.toString();
            req.session.username = user.username;
            req.session.role = user.role;

            //save the session before sending the response
            req.session.save((error) => {
                if (error) {
                    return next(error);
                }

                //redirect to the homepage after successful login
                res.redirect("/");
            });
        });

    } catch (error) {
        next(error);
    }
});

//log out the current user and end their session
app.post("/logout", (req, res, next) => {
    req.session.destroy((error) => {
        if (error) {
            return next(error);
        }

        //clear the session cookie from the browser
        res.clearCookie("connect.sid");

        //return the user to the homepage
        res.redirect("/");
    });
});

//process the registration form and create a new user account
app.post("/register", async (req, res, next) => {
    try {
        //get the submitted registration details
        const { username, email, password } = req.body;

        //check that all required fields were provided
        if (
            typeof username !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).send("Please complete all registration fields.");
        }

        //clean up the username and email
        const cleanUsername = username.trim();
        const cleanEmail = email.trim().toLowerCase();

        //check that the fields are not empty and the password is long enough
        if (!cleanUsername || !cleanEmail || password.length < 8) {
            return res.status(400).send(
                "Please enter a username, valid email and password of at least 8 characters."
            );
        }

        //check whether the username or email is already registered
        const usernameExists = await User.exists({
            username: cleanUsername
        });

        const emailExists = await User.exists({
            email: cleanEmail
        });

        //display a helpful message if either value is already registered
        if (usernameExists || emailExists) {
            let errorMessage;

            if (usernameExists && emailExists) {
                errorMessage = "That username and email are already registered. Please use different details.";
            } else if (usernameExists) {
                errorMessage = "That username is already taken. Please choose another.";
            } else {
                errorMessage = "That email address is already registered. Please use another.";
            }

            return res.status(400).render("register", {
                errorMessage,
                username: cleanUsername,
                email: cleanEmail
            });
        }

        //hash the password and generate a salt using bcrypt
        const passwordHash = await bcrypt.hash(password, 10);

        //save the new user account to mongodb
        await User.create({
            username: cleanUsername,
            email: cleanEmail,
            passwordHash
        });

        //redirect to the login page after successful registration
        res.redirect("/login");
    } catch (error) {
        next(error);
    }
});

//display the genre selection page using nunjucks
app.get("/genres", requireLogin, (req, res) => {
    const genres = [
        {
            name: "Romance",
            slug: "romance",
            emoji: "💖",
            description: "Love, connection and unexpected beginnings."
        },
        {
            name: "Mystery",
            slug: "mystery",
            emoji: "⌛",
            description: "Secrets waiting to be uncovered."
        },
        {
            name: "Dystopian",
            slug: "dystopian",
            emoji: "⚡",
            description: "A future where survival changes everything."
        },
        {
            name: "Fantasy",
            slug: "fantasy",
            emoji: "⭐",
            description: "A world of magic and mythical creatures hidden beyond the ordinary."
        }
    ];

    res.render("genre", { genres });
});


// using route parameter to get the the genere and validate to determine the next step in the story gathering 
app.get("/story/:genre", requireLogin, (req, res) => {
    // pull the genre from the url 
    const genre = req.params.genre.toLowerCase();

    // sets default setting per genre  
    const defaultSettings = {
        romance: "Coffee Shop",
        mystery: "Abandoned Carnival",
        dystopian: "Underground City", 
        fantasy: "Enchanted Forest"
    };

    // validate whether the selected genre exists
    if (!defaultSettings[genre]) {
        return res.status(400).send("That genre is not available.");
    }

    // if validation passed auto select the pre-defined setting for this genre.
    const setting = defaultSettings[genre];

    //since setting it predefined go straight to buidling the character 
    res.redirect(
        `/character?genre=${encodeURIComponent(genre)}&setting=${encodeURIComponent(setting)}`
    );
});


//determine the details of the character 
app.get("/character", requireLogin, (req, res) => {
    //reads and trims genre & setting  to compare in validation
    const genre = String(req.query.genre || "").trim().toLowerCase();
    const setting = String(req.query.setting || "").trim();

    //list allowed setting options 
    const allowedSettings = {
        romance: ["Coffee Shop"],
        mystery: ["Abandoned Carnival"],
        dystopian: ["Underground City"],
        fantasy: ["Enchanted Forest"]
    };

    //if genre doesnt matach allowed options show error message 
    if (!allowedSettings[genre]) {
        return res.status(400).send(
            'We could not identify your genre. <a href="/genres">Choose a genre again</a>.'
        );
    }

    //checking that based on the genre that minium 1 match is found in the array
    //rn i only have 1 setting per genre but my next update is going to be able to choose your setting 
    //i put this in place to account for the future change
    const validSetting = allowedSettings[genre].some(
        option => option.toLowerCase() === setting.toLowerCase()
    );

    //if validation failed show error message 
    if (!validSetting) {
        return res.status(400).send(
            'Please select a valid setting. <a href="/genres">Start again</a>.'
        );
    }

    //if validation succeded server file character.html from public to display the page 
    res.status(200).render("character");
});

//set name for class server
app.get('/api/getName', (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.json({ name: "Story Maker Machine (Laura K)" });
});

// created ajax endpoint that returns a random title from my set of pre defined titles based on the selected genre and setting
app.get("/api/story-title", requireLogin, (req, res) => {
    // get the genre and setting from the url 
    const genre = String(req.query.genre || "").trim().toLowerCase();
    const setting = String(req.query.setting || "").trim().toLowerCase();

    // check if the combo genre & setting have title options, if not give error
    if (!storyTitles[genre] || !storyTitles[genre][setting]) {
        return res.status(400).json({
            error: "Invalid genre or setting."
        });
    }

    //get the available titles for the selected combo
    const titles = storyTitles[genre][setting];

    //choose one title randomly
    const randomIndex = Math.floor(Math.random() * titles.length);
    const title = titles[randomIndex];

    // return the title as json
    res.status(200).json({ title: title });
});

//set image for class server
app.get('/api/getImage', (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.sendFile(path.join(__dirname,"library_homepage.jpg"));
});

///generate the story using the character details from the form, then display chapter one with an option to download it
app.post("/generate-story", requireLogin, async (req, res) => {    
    //get the info submitted by the character form, including the title chosen on the previous page
    const {
        genre,
        setting,
        name,
        pronouns,
        hairColour,
        hairStyle,
        hairLength,
        eyeColour,
        clothing,
        storyTitle
    } = req.body;

    //check that the submitted pronouns match an option from the list, since users could change the form data before submitting
    if (!pronounOptions[pronouns]) {
        return res.status(400).send("Please select valid pronouns.");
    }

    //get the pronoun details that the story opening functions will use when writing about the character
    const selectedPronouns = pronounOptions[pronouns];

    //group the character's details together so they can be passed to the story opening function as one object
    const character = {
        name: name.trim(),
        pronouns,
        selectedPronouns: selectedPronouns,
        hairColour,
        hairStyle,
        hairLength,
        eyeColour,
        clothing
    };

    //clean up the selected genre and setting so differences in capital letters or extra spaces don't cause a valid choice to fail
    const selectedGenre = String(genre || "").trim().toLowerCase();
    const selectedSetting = String(setting || "").trim().toLowerCase();

    //check that the submitted genre and setting have a matching story opening before trying to generate the chapter
    if (
        !storyOpenings[selectedGenre] ||
        !storyOpenings[selectedGenre][selectedSetting]
    ) {
        return res.status(400).send("Invalid genre or setting.");
    }

    //find the story opening that matches the user's choices, since each genre and setting combination has its own opening
    const selectedStory = storyOpenings[selectedGenre][selectedSetting];
    //run the selected opening function with the character details so the chapter can include the user's character
    const paragraphs = selectedStory(character);

    //check that a story title was provided
    const cleanStoryTitle = String(storyTitle || "").trim();

    if (!cleanStoryTitle) {
        return res.status(400).send("Please generate a story title before continuing.");
    }

    //save the generated story to the mongodb database
    const newStory = await Story.create({
        user: req.session.userId || undefined,
        title: cleanStoryTitle,
        genre: selectedGenre,
        setting: setting,
        character: {
            name: character.name,
            pronouns: character.pronouns,
            hairColour: character.hairColour,
            hairStyle: character.hairStyle,
            hairLength: character.hairLength,
            eyeColour: character.eyeColour,
            clothing: character.clothing
        },
        paragraphs: paragraphs
    });

    //retrieve the saved story from mongodb using its unique id
    const savedStory = await Story.findById(newStory._id);

    //check that the saved story was successfully retrieved
    if (!savedStory) {
        return res.status(500).send("Your story could not be retrieved.");
    }

    //prepare a plain text version of the retrieved story for downloading
    const downloadText = `
        ${savedStory.title}

        Character: ${savedStory.character.name}
        Pronouns: ${savedStory.character.pronouns}
        Genre: ${savedStory.genre}
        Setting: ${savedStory.setting}
        Appearance: ${savedStory.character.hairLength} ${savedStory.character.hairStyle}, ${savedStory.character.hairColour} hair, ${savedStory.character.eyeColour} eyes
        Clothing: ${savedStory.character.clothing}

        ${savedStory.paragraphs.join("\n\n")}

        What happens next is up to you...`;

    //display the story retrieved from mongodb using the nunjucks template
    res.status(200).render("story", {
        storyTitle: savedStory.title,
        storyId: savedStory._id,
        character: savedStory.character,
        genre: savedStory.genre,
        setting: savedStory.setting,
        paragraphs: savedStory.paragraphs,
        downloadText
    });
    
});

//download a saved story from mongodb as a text file
app.post("/download-story", requireLogin, async (req, res) => {

    //get the story id submitted by the download form
    const storyId = req.body.storyId;

    //check that a valid story id was provided
    if (!mongoose.Types.ObjectId.isValid(storyId)) {
        return res.status(404).send("Story not found.");
    }

    //retrieve the story while checking that it belongs to the logged-in user
    const savedStory = await Story.findOne({
        _id: storyId,
        user: req.session.userId
    });

    //check that the story exists and belongs to the current user
    if (!savedStory) {
        return res.status(404).send("Story not found.");
    }

    //prepare the plain text version using the saved database information
    const storyText = `
    ${savedStory.title}

    Character: ${savedStory.character.name}
    Pronouns: ${savedStory.character.pronouns}
    Genre: ${savedStory.genre}
    Setting: ${savedStory.setting}
    Appearance: ${savedStory.character.hairLength} ${savedStory.character.hairStyle}, ${savedStory.character.hairColour} hair, ${savedStory.character.eyeColour} eyes
    Clothing: ${savedStory.character.clothing}

    ${savedStory.paragraphs.join("\n\n")}

    What happens next is up to you...`;

    //tell the browser to download the response as a utf-8 text file
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="StoryMaker.txt"');

    //send the saved story as the downloaded file
    res.send(storyText);
});

//display all stories saved by the currently logged-in user
app.get("/my-stories", requireLogin, async (req, res) => {

    //retrieve only stories belonging to the logged-in user, showing newest stories first
    const stories = await Story.find({
        user: req.session.userId
    }).sort({ createdAt: -1 });

    //display the user's saved stories
    res.render("my-stories", {
        stories
    });
});

//open an individual saved story belonging to the logged-in user
app.get("/my-stories/:storyId", requireLogin, async (req, res) => {

    //find the requested story, making sure it belongs to the logged-in user
    const savedStory = await Story.findOne({
        _id: req.params.storyId,
        user: req.session.userId
    });

    //show an error if the story does not exist or belongs to another user
    if (!savedStory) {
        return res.status(404).send("Story not found.");
    }

    //prepare a plain text version of the story for downloading
    const downloadText = `
    ${savedStory.title}

    Character: ${savedStory.character.name}
    Pronouns: ${savedStory.character.pronouns}
    Genre: ${savedStory.genre}
    Setting: ${savedStory.setting}
    Appearance: ${savedStory.character.hairLength} ${savedStory.character.hairStyle}, ${savedStory.character.hairColour} hair, ${savedStory.character.eyeColour} eyes
    Clothing: ${savedStory.character.clothing}

    ${savedStory.paragraphs.join("\n\n")}

    What happens next is up to you...`;

    //display the saved story using the existing nunjucks template
    res.render("story", {
        storyTitle: savedStory.title,
        storyId: savedStory._id,
        character: savedStory.character,
        genre: savedStory.genre,
        setting: savedStory.setting,
        paragraphs: savedStory.paragraphs,
        downloadText
    });
});

//show a custom message when the user visits a url that doesn't match any of the available routes
app.use( (req, res) => {
    res.status(404).send("You have wandered too far from your quest. " + "Return to the library and find your path again.");
})

//catch unexpected errors passed through express so the user gets a message instead of an unhandled server error
app.use((err, req, res, next) => {
    //log the error details in the server terminal to help find and fix the problem
    console.error(err);

    //show a simple message to the user without displaying the technical error details
    res.status(500).send("Something went wrong in your story. Please try again.");
});

//connect to the mongodb database before starting the server
mongoose.connect(process.env.MONGODB_URI)
    .then(() => {
        console.log("Connected to MongoDB successfully!");

        //start the express server after the database connection succeeds
        app.listen(port, () => {
            console.log(`Server running at http://localhost:${port}`);
        });
    })
    .catch((error) => {
        console.error("MongoDB connection error:", error.message);
    });