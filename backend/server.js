const express = require("express");
const path = require("path");
const mysql = require("mysql2");

const app = express();
const PORT = 3000;

const db = mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "",
    database: "peer_tutoring_db"
});

db.connect((error) => {
    if (error) {
        console.error("Database connection failed:", error);
        return;
    }

    console.log("Connected to MySQL database.");
});

app.use(express.json());

app.use(
    express.urlencoded({
        extended: true
    })
);

app.use(
    express.static(
        path.join(__dirname, "..")
    )
);

// Register
app.post("/api/register", (req, res) => {
    const {
        name,
        email,
        password,
        role
    } = req.body;

    if (!name || !email || !password || !role) {
        return res.status(400).json({
            message: "All fields are required."
        });
    }

    const checkUserQuery = `
        SELECT user_id
        FROM users
        WHERE email = ?
    `;

    db.query(
        checkUserQuery,
        [email],
        (checkError, existingUsers) => {
            if (checkError) {
                console.error(
                    "Registration check error:",
                    checkError
                );

                return res.status(500).json({
                    message: "Unable to register."
                });
            }

            if (existingUsers.length > 0) {
                return res.status(409).json({
                    message:
                        "An account with this email already exists."
                });
            }

            const insertUserQuery = `
                INSERT INTO users
                (
                    name,
                    email,
                    password,
                    role
                )
                VALUES (?, ?, ?, ?)
            `;

            db.query(
                insertUserQuery,
                [name, email, password, role],
                (insertError, result) => {
                    if (insertError) {
                        console.error(
                            "Registration error:",
                            insertError
                        );

                        return res.status(500).json({
                            message: "Unable to register."
                        });
                    }

                    if (role !== "tutor") {
                        return res.status(201).json({
                            message:
                                "Registration successful."
                        });
                    }

                    const insertTutorProfileQuery = `
                        INSERT INTO tutorprofiles
                        (
                            user_id,
                            subject,
                            experience,
                            availability,
                            rating
                        )
                        VALUES (?, NULL, NULL, NULL, 0)
                    `;

                    db.query(
                        insertTutorProfileQuery,
                        [result.insertId],
                        (profileError) => {
                            if (profileError) {
                                console.error(
                                    "Tutor profile creation error:",
                                    profileError
                                );

                                return res.status(500).json({
                                    message:
                                        "User was created, but the tutor profile could not be created."
                                });
                            }

                            return res.status(201).json({
                                message:
                                    "Registration successful."
                            });
                        }
                    );
                }
            );
        }
    );
});

// Login
app.post("/api/login", (req, res) => {
    const {
        email,
        password
    } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            message: "Email and password are required."
        });
    }

    const query = `
        SELECT
            user_id,
            name,
            email,
            role
        FROM users
        WHERE email = ?
        AND password = ?
    `;

    db.query(
        query,
        [email, password],
        (error, results) => {
            if (error) {
                console.error("Login error:", error);

                return res.status(500).json({
                    message: "Unable to log in."
                });
            }

            if (results.length === 0) {
                return res.status(401).json({
                    message:
                        "Incorrect email or password."
                });
            }

            const user = results[0];

            return res.json({
                message: "Login successful.",
                user: {
                    userId: user.user_id,
                    name: user.name,
                    email: user.email,
                    role: user.role
                }
            });
        }
    );
});

// Load tutors
app.get("/api/tutors", (req, res) => {
    const query = `
        SELECT
            tp.tutor_id,
            u.user_id,
            u.name,
            u.email,
            tp.subject,
            tp.experience,
            tp.availability,
            tp.rating
        FROM users u
        INNER JOIN tutorprofiles tp
            ON u.user_id = tp.user_id
        WHERE u.role = 'tutor'
        ORDER BY u.name
    `;

    db.query(query, (error, results) => {
        if (error) {
            console.error("Tutor loading error:", error);

            return res.status(500).json({
                message: "Unable to load tutors."
            });
        }

        return res.json(results);
    });
});

// Schedule a session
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
            message: "All required fields must be completed."
        });
    }

    const checkTutorQuery = `
        SELECT tutor_id
        FROM tutorprofiles
        WHERE tutor_id = ?
    `;

    db.query(
        checkTutorQuery,
        [tutorId],
        (checkError, tutorResults) => {
            if (checkError) {
                console.error(
                    "Tutor validation error:",
                    checkError
                );

                return res.status(500).json({
                    message:
                        "Unable to validate the selected tutor."
                });
            }

            if (tutorResults.length === 0) {
                return res.status(400).json({
                    message:
                        "The selected tutor does not exist."
                });
            }

            const insertSessionQuery = `
                INSERT INTO sessions
                (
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
                insertSessionQuery,
                [
                    studentId,
                    tutorId,
                    subject,
                    sessionDate,
                    sessionTime,
                    notes || null
                ],
                (insertError, result) => {
                    if (insertError) {
                        console.error(
                            "Scheduling error:",
                            insertError
                        );

                        return res.status(500).json({
                            message:
                                "Unable to schedule session."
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

// Load a student's sessions
app.get(
    "/api/students/:studentId/sessions",
    (req, res) => {
        const studentId = req.params.studentId;

        const query = `
            SELECT
                s.session_id,
                s.subject,
                s.session_date,
                s.session_time,
                s.notes,
                s.status,
                u.name AS tutor_name
            FROM sessions s
            INNER JOIN tutorprofiles tp
                ON s.tutor_id = tp.tutor_id
            INNER JOIN users u
                ON tp.user_id = u.user_id
            WHERE s.student_id = ?
            ORDER BY
                s.session_date ASC,
                s.session_time ASC
        `;

        db.query(
            query,
            [studentId],
            (error, results) => {
                if (error) {
                    console.error(
                        "Student session loading error:",
                        error
                    );

                    return res.status(500).json({
                        message:
                            "Unable to load sessions."
                    });
                }

                return res.json(results);
            }
        );
    }
);

app.listen(PORT, () => {
    console.log(
        `Server running at http://localhost:${PORT}`
    );
});
