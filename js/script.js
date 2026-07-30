const API_URL = "http://localhost:3000/api";

document.addEventListener("DOMContentLoaded", () => {
    setupRegistration();
    setupLogin();
    setupLogout();
    protectDashboard();
    displayLoggedInUser();
    setupSchedule();
    loadStudentSessions();
});

function showMessage(elementId, message, type = "error") {
    const messageElement = document.getElementById(elementId);

    if (!messageElement) {
        alert(message);
        return;
    }

    messageElement.textContent = message;
    messageElement.className = `form-message ${type}`;
}

function setupRegistration() {
    const registerForm = document.getElementById("register-form");

    if (!registerForm) {
        return;
    }

    registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const name = document.getElementById("fullname").value.trim();
        const email = document.getElementById("register-email").value.trim();
        const password = document.getElementById("register-password").value;
        const confirmPassword =
            document.getElementById("confirm-password").value;
        const role = document.getElementById("role").value;

        if (password !== confirmPassword) {
            showMessage(
                "register-message",
                "The passwords do not match."
            );
            return;
        }

        if (password.length < 6) {
            showMessage(
                "register-message",
                "Password must be at least 6 characters."
            );
            return;
        }

        try {
            const response = await fetch(`${API_URL}/register`, {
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

            if (!response.ok) {
                showMessage(
                    "register-message",
                    data.message || "Registration failed."
                );
                return;
            }

            showMessage(
                "register-message",
                "Account created. Redirecting to login...",
                "success"
            );

            registerForm.reset();

            setTimeout(() => {
                window.location.href = "login.html";
            }, 1200);
        } catch (error) {
            console.error("Registration request error:", error);

            showMessage(
                "register-message",
                "Could not connect to the server. Make sure npm start is running."
            );
        }
    });
}

function setupLogin() {
    const loginForm = document.getElementById("login-form");

    if (!loginForm) {
        return;
    }

    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = document.getElementById("login-email").value.trim();
        const password =
            document.getElementById("login-password").value;

        try {
            const response = await fetch(`${API_URL}/login`, {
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
                showMessage(
                    "login-message",
                    data.message || "Login failed."
                );
                return;
            }

            localStorage.setItem(
                "peerTutoringUser",
                JSON.stringify(data.user)
            );

            showMessage(
                "login-message",
                "Login successful. Redirecting...",
                "success"
            );

            setTimeout(() => {
                if (data.user.role === "tutor") {
                    window.location.href = "tutor-dashboard.html";
                } else {
                    window.location.href = "student-dashboard.html";
                }
            }, 800);
        } catch (error) {
            console.error("Login request error:", error);

            showMessage(
                "login-message",
                "Could not connect to the server. Make sure npm start is running."
            );
        }
    });
}

function getLoggedInUser() {
    const savedUser = localStorage.getItem("peerTutoringUser");

    if (!savedUser) {
        return null;
    }

    try {
        return JSON.parse(savedUser);
    } catch (error) {
        localStorage.removeItem("peerTutoringUser");
        return null;
    }
}

function setupLogout() {
    const logoutLinks = document.querySelectorAll(".logout-link");

    logoutLinks.forEach((link) => {
        link.addEventListener("click", (event) => {
            event.preventDefault();

            localStorage.removeItem("peerTutoringUser");
            window.location.href = "login.html";
        });
    });
}

function protectDashboard() {
    const protectedPage = document.body.dataset.protected;
    const requiredRole = document.body.dataset.role;

    if (protectedPage !== "true") {
        return;
    }

    const user = getLoggedInUser();

    if (!user) {
        window.location.href = "login.html";
        return;
    }

    if (requiredRole && user.role !== requiredRole) {
        if (user.role === "tutor") {
            window.location.href = "tutor-dashboard.html";
        } else {
            window.location.href = "student-dashboard.html";
        }
    }
}

function displayLoggedInUser() {
    const user = getLoggedInUser();
    const welcomeName = document.getElementById("welcome-name");

    if (user && welcomeName) {
        welcomeName.textContent = user.name;
    }
}

function setupSchedule() {
    const scheduleForm = document.getElementById("schedule-form");

    if (!scheduleForm) {
        return;
    }

    scheduleForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const user = getLoggedInUser();

        if (!user) {
            window.location.href = "login.html";
            return;
        }

        const tutorId =
            document.getElementById("schedule-tutor").value;

        const subject =
            document.getElementById("schedule-subject").value.trim();

        const sessionDate =
            document.getElementById("schedule-date").value;

        const sessionTime =
            document.getElementById("schedule-time").value;

        const notes =
            document.getElementById("schedule-notes").value.trim();

        try {
            const response = await fetch(`${API_URL}/sessions`, {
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

            if (!response.ok) {
                showMessage(
                    "schedule-message",
                    data.message || "Unable to schedule session."
                );
                return;
            }

            showMessage(
                "schedule-message",
                "Session scheduled successfully.",
                "success"
            );

            setTimeout(() => {
                window.location.href = "student-dashboard.html";
            }, 800);
        } catch (error) {
            console.error("Schedule request error:", error);

            showMessage(
                "schedule-message",
                "Could not connect to the server."
            );
        }
    });
}

async function loadStudentSessions() {
    const sessionList =
        document.getElementById("student-session-list");

    if (!sessionList) {
        return;
    }

    const user = getLoggedInUser();

    if (!user) {
        return;
    }

    try {
        const response = await fetch(
            `${API_URL}/students/${user.userId}/sessions`
        );

        const sessions = await response.json();

        if (!response.ok) {
            throw new Error("Unable to load sessions.");
        }

        if (sessions.length === 0) {
            return;
        }

        sessionList.innerHTML = sessions
            .map((session) => {
                const date = new Date(
                    session.session_date
                ).toLocaleDateString();

                return `
                    <article class="session-card">
                        <h3>${session.subject}</h3>

                        <p>
                            <strong>Tutor:</strong>
                            ${session.tutor_name}
                        </p>

                        <p>
                            <strong>Date:</strong>
                            ${date}
                        </p>

                        <p>
                            <strong>Time:</strong>
                            ${session.session_time}
                        </p>

                        <p>
                            <strong>Status:</strong>
                            ${session.status || "Pending"}
                        </p>
                    </article>
                `;
            })
            .join("");
    } catch (error) {
        console.error("Session loading error:", error);

        sessionList.innerHTML = `
            <article class="session-card empty-state">
                <h3>Unable to load sessions</h3>

                <p>
                    Make sure the server and MySQL database are running.
                </p>
            </article>
        `;
    }
}
