const API_URL = "https://library-api-lime.vercel.app/api";

async function register(userData) {
    try {
        const res = await fetch(`${API_URL}/auth/register`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                name: userData.name,
                email: userData.email,
                password: userData.password,
                role: "member"
            })
        });

        const data = await res.json();

        if (!res.ok) {
            return {
                success: false,
                error: data.message || "Registrasi gagal"
            };
        }

        return {
            success: true,
            data: data.data
        };
    } catch (err) {
        return {
            success: false,
            error: err.message
        };
    }
}

async function login(email, password) {
    try {
        const res = await fetch(`${API_URL}/auth/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ email, password })
        });

        const data = await res.json();

        if (!res.ok) {
            return {
                success: false,
                error: data.message || "Login gagal"
            };
        }

        // Simpan token dan user data
        const token = data.data?.accessToken || data.accessToken;
        const user = data.data?.user || data.user;

        if (token) {
            localStorage.setItem("accessToken", token);
        }
        if (user) {
            localStorage.setItem("user", JSON.stringify(user));
        }

        return {
            success: true,
            user: user,
            token: token
        };
    } catch (err) {
        return {
            success: false,
            error: err.message
        };
    }
}

function logout() {
    localStorage.clear();
    window.location.href = "login.html";
}

function getToken() {
    return localStorage.getItem("accessToken");
}

function getCurrentUser() {
    const user = localStorage.getItem("user");
    return user ? JSON.parse(user) : null;
}

function isLoggedIn() {
    return !!localStorage.getItem("accessToken");
}

function isAdmin() {
    const user = getCurrentUser();
    return user && user.role === "admin";
}