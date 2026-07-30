function getLoggedInUser() {
    const savedUser =
        localStorage.getItem("loggedInUser") ||
        localStorage.getItem("user");

    if (!savedUser) {
        return null;
    }

    try {
        return JSON.parse(savedUser);
    } catch (error) {
        return null;
    }
}

// Registration
function setupRegistration() {
    const registerForm = document.getElementById("register-form");

    if (!registerForm) {
        return;
    }

    registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const name = document.getElementById("name").value;
        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;
        const role = document.getElementById("role").value;
        const message = document.getElementById("register-message");

        try {
            const response = await fetch("/api/register", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name,
                    email,
                    password,
                    role
                })
            });

            const data = await response.json();

            if (message) {
                message.textContent = data.message;
            }

            if (response.ok) {
                registerForm.reset();

                setTimeout(() => {
                    window.location.href = "login.html";
                }, 1000);
            }
        } catch (error) {
            console.error("Registration error:", error);

            if (message) {
                message.textContent = "Unable to register.";
            }
        }
    });
}

// Login
function setupLogin() {
    const loginForm = document.getElementById("login-form");

    if (!loginForm) {
        return;
    }

    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;
        const message = document.getElementById("login-message");

        try {
            const response = await fetch("/api/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email,
                    password
                })
            });

            const data = await response.json();

            if (!response.ok) {
                if (message) {
                    message.textContent = data.message;
                }

                return;
            }

            localStorage.setItem(
                "loggedInUser",
                JSON.stringify(data.user)
            );

            localStorage.setItem(
                "user",
                JSON.stringify(data.user)
            );

            if (data.user.role === "student") {
                window.location.href = "student-dashboard.html";
            } else {
                window.location.href = "tutor-dashboard.html";
            }
        } catch (error) {
            console.error("Login error:", error);

            if (message) {
                message.textContent = "Unable to log in.";
            }
        }
    });
}

// Logout
function setupLogout() {
    const logoutLinks = document.querySelectorAll(".logout-link");

    logoutLinks.forEach((link) => {
        link.addEventListener("click", (event) => {
            event.preventDefault();

            localStorage.removeItem("loggedInUser");
            localStorage.removeItem("user");

            window.location.href = "login.html";
        });
    });
}

// Protect student and tutor pages
function protectDashboard() {
    const protectedPage = document.body.dataset.protected;

    if (protectedPage !== "true") {
        return;
    }

    const user = getLoggedInUser();

    if (!user) {
        window.location.href = "login.html";
        return;
    }

    const requiredRole = document.body.dataset.role;

    if (requiredRole && user.role !== requiredRole) {
        if (user.role === "student") {
            window.location.href = "student-dashboard.html";
        } else {
            window.location.href = "tutor-dashboard.html";
        }
    }
}

// Display logged-in user's name
function displayLoggedInUser() {
    const welcomeName = document.getElementById("welcome-name");
    const user = getLoggedInUser();

    if (welcomeName && user) {
        welcomeName.textContent = user.name;
    }
}

// Load tutors onto tutors page
async function loadTutors() {
    const tutorList = document.getElementById("tutor-list");

    if (!tutorList) {
        return;
    }

    try {
        const response = await fetch("/api/tutors");
        const tutors = await response.json();

        tutorList.innerHTML = "";

        if (!response.ok || tutors.length === 0) {
            tutorList.innerHTML = "<p>No tutors are available.</p>";
            return;
        }

        tutors.forEach((tutor) => {
            const card = document.createElement("article");

            card.className = "tutor-card";

            card.innerHTML = `
                <h2>${tutor.name}</h2>
                <p><strong>Subject:</strong> ${
                    tutor.subject || "Not provided"
                }</p>
                <p><strong>Experience:</strong> ${
                    tutor.experience || "Not provided"
                }</p>
                <p><strong>Availability:</strong> ${
                    tutor.availability || "Not provided"
                }</p>
                <p><strong>Rating:</strong> ${
                    tutor.rating || "No ratings yet"
                }</p>
                <a
                    href="schedule.html?tutorId=${tutor.user_id}"
                    class="btn"
                >
                    Request Session
                </a>
            `;

            tutorList.appendChild(card);
        });
    } catch (error) {
        console.error("Unable to load tutors:", error);
        tutorList.innerHTML = "<p>Unable to load tutors.</p>";
    }
}

// Load tutors into schedule dropdown
async function loadScheduleTutors() {
    const tutorSelect = document.getElementById("schedule-tutor");

    if (!tutorSelect) {
        return;
    }

    try {
        const response = await fetch("/api/tutors");
        const tutors = await response.json();

        tutorSelect.innerHTML =
            '<option value="">Select a tutor</option>';

        if (!response.ok) {
            console.error("Tutor request failed:", tutors);
            return;
        }

        tutors.forEach((tutor) => {
            const option = document.createElement("option");

            option.value = tutor.user_id;
            option.textContent = tutor.name;

            tutorSelect.appendChild(option);
        });

        const parameters = new URLSearchParams(
            window.location.search
        );

        const selectedTutorId = parameters.get("tutorId");

        if (selectedTutorId) {
            tutorSelect.value = selectedTutorId;
        }
    } catch (error) {
        console.error("Unable to load schedule tutors:", error);
    }
}

// Schedule tutoring session
function setupSchedule() {
    const scheduleForm = document.getElementById("schedule-form");

    if (!scheduleForm) {
        return;
    }

    scheduleForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const user = getLoggedInUser();
        const message = document.getElementById("schedule-message");

        if (!user || user.role !== "student") {
            if (message) {
                message.textContent =
                    "You must be logged in as a student.";
            }

            return;
        }

        const tutorId =
            document.getElementById("schedule-tutor").value;

        const subject =
            document.getElementById("schedule-subject").value;

        const sessionDate =
            document.getElementById("schedule-date").value;

        const sessionTime =
            document.getElementById("schedule-time").value;

        const notes =
            document.getElementById("schedule-notes").value;

        try {
            const response = await fetch("/api/sessions", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    studentId: user.userId,
                    tutorId,
                    subject,
                    sessionDate,
                    sessionTime,
                    notes
                })
            });

            const data = await response.json();

            if (message) {
                message.textContent = data.message;
            }

            if (response.ok) {
                setTimeout(() => {
                    window.location.href =
                        "student-dashboard.html";
                }, 1000);
            }
        } catch (error) {
            console.error("Scheduling error:", error);

            if (message) {
                message.textContent =
                    "Unable to schedule session.";
            }
        }
    });
}

// Load scheduled sessions on student dashboard
async function loadStudentSessions() {
    const sessionList = document.getElementById(
        "student-session-list"
    );

    if (!sessionList) {
        return;
    }

    const user = getLoggedInUser();

    if (!user || user.role !== "student") {
        return;
    }

    try {
        const response = await fetch(
            `/api/students/${user.userId}/sessions`
        );

        const sessions = await response.json();

        if (!response.ok) {
            sessionList.innerHTML =
                "<p>Unable to load sessions.</p>";
            return;
        }

        if (sessions.length === 0) {
            sessionList.innerHTML = `
                <article class="session-card empty-state">
                    <h3>No upcoming sessions</h3>
                    <p>
                        You have not scheduled any tutoring
                        sessions yet.
                    </p>
                    <a href="schedule.html" class="btn">
                        Schedule a Session
                    </a>
                </article>
            `;

            return;
        }

        sessionList.innerHTML = "";

        sessions.forEach((session) => {
            const card = document.createElement("article");

            card.className = "session-card";

            const date = new Date(
                `${session.session_date}T00:00:00`
            );

            card.innerHTML = `
                <h3>${session.subject}</h3>
                <p>
                    <strong>Tutor:</strong>
                    ${session.tutor_name}
                </p>
                <p>
                    <strong>Date:</strong>
                    ${date.toLocaleDateString()}
                </p>
                <p>
                    <strong>Time:</strong>
                    ${session.session_time}
                </p>
                <p>
                    <strong>Status:</strong>
                    ${session.status}
                </p>
            `;

            sessionList.appendChild(card);
        });
    } catch (error) {
        console.error("Unable to load sessions:", error);

        sessionList.innerHTML =
            "<p>Unable to load sessions.</p>";
    }
}

document.addEventListener("DOMContentLoaded", () => {
    setupRegistration();
    setupLogin();
    setupLogout();
    protectDashboard();
    displayLoggedInUser();
    loadTutors();
    loadScheduleTutors();
    setupSchedule();
    loadStudentSessions();
});
