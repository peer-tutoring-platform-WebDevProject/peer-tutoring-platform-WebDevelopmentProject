require("dotenv").config({ path: __dirname + "/.env" });

const path = require("path");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const db = require("./db");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve the HTML, CSS, and JavaScript files
app.use(express.static(path.join(__dirname, "..")));

app.get("/api/status", (req, res) => {
    res.json({ message: "Peer Tutoring backend is running" });
});

// Register a new user
app.post("/api/register", async (req, res) => {
    try {
        const { name, email, password, role } = req.body;

        if (!name || !email || !password || !role) {
            return res.status(400).json({
                message: "All fields are required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const normalizedRole = role.trim().toLowerCase();

        if (!["student", "tutor"].includes(normalizedRole)) {
            return res.status(400).json({
                message: "Role must be student or tutor."
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                message: "Password must be at least 6 characters."
            });
        }

        const checkUserSql = "SELECT user_id FROM users WHERE email = ?";

        db.query(checkUserSql, [normalizedEmail], async (checkError, users) => {
            if (checkError) {
                console.error("User lookup error:", checkError);

                return res.status(500).json({
                    message: "Unable to check account."
                });
            }

            if (users.length > 0) {
                return res.status(409).json({
                    message: "An account with this email already exists."
                });
            }

            const hashedPassword = await bcrypt.hash(password, 10);

            const insertUserSql = `
                INSERT INTO users (name, email, password, role)
                VALUES (?, ?, ?, ?)
            `;

            db.query(
                insertUserSql,
                [name.trim(), normalizedEmail, hashedPassword, normalizedRole],
                (insertError, result) => {
                    if (insertError) {
                        console.error("Registration error:", insertError);

                        return res.status(500).json({
                            message: "Registration failed."
                        });
                    }

                    // Automatically create an empty tutor profile
                    if (normalizedRole === "tutor") {
                        const tutorProfileSql = `
                            INSERT INTO tutor_profiles (user_id)
                            VALUES (?)
                        `;

                        db.query(
                            tutorProfileSql,
                            [result.insertId],
                            (profileError) => {
                                if (profileError) {
                                    console.error(
                                        "Tutor profile creation error:",
                                        profileError
                                    );
                                }
                            }
                        );
                    }

                    return res.status(201).json({
                        message: "Account created successfully."
                    });
                }
            );
        });
    } catch (error) {
        console.error("Register route error:", error);

        return res.status(500).json({
            message: "Server error."
        });
    }
});

// Login
app.post("/api/login", (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            message: "Email and password are required."
        });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const sql = `
        SELECT user_id, name, email, password, role
        FROM users
        WHERE email = ?
    `;

    db.query(sql, [normalizedEmail], async (error, users) => {
        if (error) {
            console.error("Login database error:", error);

            return res.status(500).json({
                message: "Login failed."
            });
        }

        if (users.length === 0) {
            return res.status(401).json({
                message: "Incorrect email or password."
            });
        }

        const user = users[0];
        const passwordMatches = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatches) {
            return res.status(401).json({
                message: "Incorrect email or password."
            });
        }

        return res.json({
            message: "Login successful.",
            user: {
                userId: user.user_id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    });
});

// Return all tutors
app.get("/api/tutors", (req, res) => {
    const sql = `
        SELECT
            u.user_id,
            u.name,
            u.email,
            tp.subject,
            tp.experience,
            tp.availability,
            tp.rating
        FROM users u
        LEFT JOIN tutor_profiles tp
            ON u.user_id = tp.user_id
        WHERE u.role = 'tutor'
        ORDER BY u.name
    `;

    db.query(sql, (error, tutors) => {
        if (error) {
            console.error("Tutor lookup error:", error);

            return res.status(500).json({
                message: "Unable to load tutors."
            });
        }

        return res.json(tutors);
    });
});

// Send index.html when opening the website
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "index.html"));
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
