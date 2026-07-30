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
    res.json({
        message: "Peer Tutoring backend is running"
    });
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

        const checkUserSql = `
            SELECT user_id
            FROM users
            WHERE email = ?
        `;

        db.query(
            checkUserSql,
            [normalizedEmail],
            async (checkError, users) => {
                if (checkError) {
                    console.error("User lookup error:", checkError);

                    return res.status(500).json({
                        message: "Unable to check account."
                    });
                }

                if (users.length > 0) {
                    return res.status(409).json({
                        message:
                            "An account with this email already exists."
                    });
                }

                const hashedPassword = await bcrypt.hash(
                    password,
                    10
                );

                const insertUserSql = `
                    INSERT INTO users (
                        name,
                        email,
                        password,
                        role
                    )
                    VALUES (?, ?, ?, ?)
                `;

                db.query(
                    insertUserSql,
                    [
                        name.trim(),
                        normalizedEmail,
                        hashedPassword,
                        normalizedRole
                    ],
                    (insertError, result) => {
                        if (insertError) {
                            console.error(
                                "Registration error:",
                                insertError
                            );

                            return res.status(500).json({
                                message: "Registration failed."
                            });
                        }

                        if (normalizedRole === "tutor") {
                            const tutorProfileSql = `
                                INSERT INTO tutor_profiles (
                                    user_id
                                )
                                VALUES (?)
                            `;

                            db.query(
                                tutorProfileSql,
                                [result.insertId],
                                (profileError) => {
                                    if (profileError) {
                                        console.error(
                                            "Tutor profile error:",
                                            profileError
                                        );
                                    }
                                }
                            );
                        }

                        return res.status(201).json({
                            message:
                                "Account created successfully."
                        });
                    }
                );
            }
        );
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
        SELECT
            user_id,
            name,
            email,
            password,
            role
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

// Schedule a tutoring session
app.post("/api/sessions", (req, res) => {
    const {
        studentId,
        tutorId,
        subject,
        sessionDate,
        sessionTime,
        notes
    } = req.body;

    if (
        !studentId ||
        !tutorId ||
        !subject ||
        !sessionDate ||
        !sessionTime
    ) {
        return res.status(400).json({
            message:
                "Tutor, subject, date, and time are required."
        });
    }

    const selectedDateTime = new Date(
        `${sessionDate}T${sessionTime}`
    );

    if (
        Number.isNaN(selectedDateTime.getTime()) ||
        selectedDateTime <= new Date()
    ) {
        return res.status(400).json({
            message: "Please select a future date and time."
        });
    }

    const conflictSql = `
        SELECT session_id
        FROM sessions
        WHERE tutor_id = ?
        AND session_date = ?
        AND session_time = ?
        AND status IN ('pending', 'accepted')
    `;

    db.query(
        conflictSql,
        [tutorId, sessionDate, sessionTime],
        (conflictError, conflicts) => {
            if (conflictError) {
                console.error(
                    "Schedule conflict error:",
                    conflictError
                );

                return res.status(500).json({
                    message: "Unable to check tutor availability."
                });
            }

            if (conflicts.length > 0) {
                return res.status(409).json({
                    message:
                        "That tutor already has a session at this time."
                });
            }

            const insertSql = `
                INSERT INTO sessions (
                    student_id,
                    tutor_id,
                    subject,
                    session_date,
                    session_time,
                    notes
                )
                VALUES (?, ?, ?, ?, ?, ?)
            `;

            db.query(
                insertSql,
                [
                    studentId,
                    tutorId,
                    subject.trim(),
                    sessionDate,
                    sessionTime,
                    notes ? notes.trim() : null
                ],
                (insertError, result) => {
                    if (insertError) {
                        console.error(
                            "Session scheduling error:",
                            insertError
                        );

                        return res.status(500).json({
                            message:
                                "Unable to schedule the session."
                        });
                    }

                    return res.status(201).json({
                        message:
                            "Session scheduled successfully.",
                        sessionId: result.insertId
                    });
                }
            );
        }
    );
});

// Return a student's scheduled sessions
app.get(
    "/api/students/:studentId/sessions",
    (req, res) => {
        const studentId = req.params.studentId;

        const sql = `
            SELECT
                s.session_id,
                s.subject,
                s.session_date,
                s.session_time,
                s.status,
                s.notes,
                u.name AS tutor_name
            FROM sessions s
            INNER JOIN users u
                ON s.tutor_id = u.user_id
            WHERE s.student_id = ?
            ORDER BY
                s.session_date ASC,
                s.session_time ASC
        `;

        db.query(sql, [studentId], (error, sessions) => {
            if (error) {
                console.error(
                    "Student session lookup error:",
                    error
                );

                return res.status(500).json({
                    message: "Unable to load sessions."
                });
            }

            return res.json(sessions);
        });
    }
);

// Send index.html when opening the website
app.get("/", (req, res) => {
    res.sendFile(
        path.join(__dirname, "..", "index.html")
    );
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(
        `Server running at http://localhost:${PORT}`
    );
});
