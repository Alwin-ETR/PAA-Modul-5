const BOOK_API = "https://library-api-lime.vercel.app/api";

function ambilToken() {
    return localStorage.getItem("accessToken");
}

function getCurrentUser() {
    const user = localStorage.getItem("user");
    return user ? JSON.parse(user) : null;
}

async function requestAPI(endpoint, options = {}) {
    const token = ambilToken();

    const response = await fetch(`${BOOK_API}${endpoint}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(options.headers || {})
        }
    });

    let result;
    const contentType = response.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
        result = await response.json();
    } else {
        result = { message: await response.text() };
    }

    return { response, result };
}

async function getBooks() {
    try {
        const { result } = await requestAPI("/books");
        if (result.data && result.data.books) {
            return result.data.books;
        }
        if (result.data && Array.isArray(result.data)) {
            return result.data;
        }
        if (Array.isArray(result)) {
            return result;
        }
        return [];
    } catch (error) {
        console.error("Get books error:", error);
        return [];
    }
}

async function getBookById(id) {
    try {
        const { result } = await requestAPI(`/books/${id}`);
        return result.data || null;
    } catch {
        return null;
    }
}

async function addBook(bookData) {
    try {
        // Generate ISBN unik menggunakan timestamp + random
        const timestamp = Date.now();
        const random = Math.floor(Math.random() * 10000);
        const isbn = `${timestamp}${random}`;
        
        // Mapping kategori
        const categoryMap = {
            "fiction": "fiksi",
            "fiksi": "fiksi",
            "non-fiction": "edukasi",
            "non-fiksi": "edukasi",
            "technology": "teknologi",
            "teknologi": "teknologi",
            "science": "sains",
            "sains": "sains",
            "history": "sejarah",
            "sejarah": "sejarah",
            "education": "edukasi",
            "edukasi": "edukasi"
        };
        
        let kategoriInput = (bookData.kategori || bookData.category || "fiksi").toLowerCase();
        let category = categoryMap[kategoriInput] || "fiksi";
        
        const payload = {
            title: bookData.title,
            author: bookData.author,
            category: category,
            totalCopies: Number(bookData.totalCopies),
            isbn: isbn,  // ISBN unik setiap kali tambah buku
            publisher: "Perpustakaan Digital",
            publishYear: new Date().getFullYear(),
            description: `Buku ${bookData.title} karya ${bookData.author}`,
            pages: Math.floor(Math.random() * 300) + 50,
            location: "Rak Umum",
            coverImage: ""
        };

        console.log("📤 Mengirim payload:", JSON.stringify(payload, null, 2));

        const { response, result } = await requestAPI("/books", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        console.log("📥 Response status:", response.status);
        console.log("📥 Response data:", result);

        if (!response.ok) {
            let errorMessage = "Gagal tambah buku";
            if (result && result.message) {
                errorMessage = result.message;
                // Jika error karena duplicate ISBN, coba lagi dengan ISBN baru
                if (errorMessage.includes("duplicate key error") || errorMessage.includes("E11000")) {
                    return addBook(bookData); // Recursive retry with new ISBN
                }
            }
            throw new Error(errorMessage);
        }

        return { success: true, data: result.data, isbn: payload.isbn };
    } catch (error) {
        console.error("Add book error:", error);
        return { success: false, error: error.message };
    }
}

async function updateBook(id, bookData) {
    try {
        // Mapping kategori dari input ke format yang diterima API
        const categoryMap = {
            "fiction": "fiksi",
            "non-fiction": "edukasi",
            "technology": "teknologi",
            "science": "sains",
            "history": "sejarah",
            "education": "edukasi",
            "fiksi": "fiksi",
            "teknologi": "teknologi",
            "sains": "sains",
            "sejarah": "sejarah",
            "edukasi": "edukasi"
        };
        
        let categoryInput = bookData.category;
        let category = categoryMap[categoryInput] || "fiksi";
        
        const payload = {
            title: bookData.title,
            author: bookData.author,
            category: category,
            totalCopies: Number(bookData.totalCopies)
        };

        console.log("📤 Update payload:", payload);

        const { response, result } = await requestAPI(`/books/${id}`, {
            method: "PUT",
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            throw new Error(result.message || "Gagal update buku");
        }

        return { success: true };

    } catch (error) {
        console.error("Update book error:", error);
        return { success: false, error: error.message };
    }
}

async function deleteBookAPI(id) {
    try {
        const { response, result } = await requestAPI(`/books/${id}`, {
            method: "DELETE"
        });

        if (!response.ok) {
            throw new Error(result.message || "Gagal hapus");
        }

        return { success: true };

    } catch (error) {
        return { success: false, error: error.message };
    }
}

// ========== LOANS ==========
async function getLoans() {
    try {
        const { result } = await requestAPI("/loans");
        if (result.data && result.data.loans) return result.data.loans;
        if (result.data && Array.isArray(result.data)) return result.data;
        if (Array.isArray(result)) return result;
        return [];
    } catch (error) {
        console.error("Get loans error:", error);
        return [];
    }
}

async function borrowBookWithDuration(bookId, duration) {
    try {
        console.log("Meminjam buku ID:", bookId, "dengan durasi:", duration, "hari");
        
        const token = ambilToken();
        if (!token) {
            throw new Error("Anda belum login. Silakan login kembali.");
        }
        
        let user = getCurrentUser();
        
        // Jika user tidak lengkap, coba ambil ulang dari API
        if (!user || (!user.id && !user._id)) {
            console.log("Data user tidak lengkap, mencoba refresh...");
            const meRes = await requestAPI("/auth/me");
            if (meRes.response.ok && meRes.result.data) {
                const freshUser = meRes.result.data;
                // Pastikan memiliki id
                if (!freshUser.id && freshUser._id) freshUser.id = freshUser._id;
                if (!freshUser._id && freshUser.id) freshUser._id = freshUser.id;
                localStorage.setItem("user", JSON.stringify(freshUser));
                user = freshUser;
                console.log("✅ Data user berhasil di-refresh:", user);
            } else {
                throw new Error("Token tidak valid. Silakan login ulang.");
            }
        }
        
        const memberId = user?.id || user?._id;
        
        if (!memberId) {
            throw new Error("Data member tidak ditemukan. Silakan login ulang.");
        }
        
        if (duration > 7) {
            throw new Error("Durasi peminjaman maksimal 7 hari!");
        }
        if (duration < 1) {
            throw new Error("Durasi peminjaman minimal 1 hari!");
        }
        
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + duration);
        
        const payload = {
            bookId: bookId,
            memberId: memberId,
            duration: duration,
            dueDate: dueDate.toISOString()
        };
        
        console.log(`📚 Meminjam dengan durasi ${duration} hari, batas kembali: ${dueDate.toLocaleDateString()}`);
        console.log("Payload:", payload);
        
        const { response, result } = await requestAPI("/loans/borrow", {
            method: "POST",
            body: JSON.stringify(payload)
        });
        
        if (!response.ok) {
            let errorMessage = result?.message || "Gagal meminjam buku";
            throw new Error(errorMessage);
        }
        
        const dueDateStr = result.data?.dueDate ? new Date(result.data.dueDate).toLocaleDateString() : dueDate.toLocaleDateString();
        
        return { 
            success: true, 
            data: result.data, 
            dueDate: dueDateStr, 
            duration: duration 
        };
        
    } catch (error) {
        console.error("Borrow error:", error);
        return { success: false, error: error.message };
    }
}

async function returnBook(loanId) {
    try {
        console.log("Mengembalikan buku loan ID:", loanId);
        
        const { response, result } = await requestAPI(`/loans/${loanId}/return`, {
            method: "PUT"
        });

        console.log("Return response:", response.status, result);

        if (!response.ok) {
            throw new Error(result?.message || "Gagal mengembalikan buku");
        }

        if (result.data?.fine && result.data.fine.amount > 0) {
            alert(`⚠️ Buku dikembalikan TERLAMBAT!\n💸 Denda: Rp ${result.data.fine.amount.toLocaleString()}\n📝 Silakan bayar denda di menu "Bayar Denda".`);
        }

        return { success: true, data: result.data };
    } catch (error) {
        console.error("Return error:", error);
        return { success: false, error: error.message };
    }
}

// ========== FINES ==========
async function getFines() {
    try {
        const { result } = await requestAPI("/fines");
        if (result.data && result.data.fines) return result.data.fines;
        if (result.data && Array.isArray(result.data)) return result.data;
        if (Array.isArray(result)) return result;
        return [];
    } catch (error) {
        console.error("Get fines error:", error);
        return [];
    }
}

// MEMBER: Bayar denda (update status menjadi paid)
async function payFine(fineId, paymentMethod, notes) {
    try {
        console.log("Membayar denda ID:", fineId, "dengan metode:", paymentMethod);
        
        const payload = {
            status: "paid",
            paymentMethod: paymentMethod,
            notes: notes || "Pembayaran denda",
            paidAt: new Date().toISOString()
        };
        
        console.log("Payload pembayaran (update):", payload);
        
        // Gunakan method PATCH untuk update status denda
        const { response, result } = await requestAPI(`/fines/${fineId}`, {
            method: "PATCH",
            body: JSON.stringify(payload)
        });

        console.log("Pay fine response:", response.status, result);
        
        if (response.status === 404) {
            throw new Error("Endpoint update denda tidak ditemukan. Coba method PUT.");
        }
        
        if (!response.ok) {
            // Coba dengan method PUT sebagai alternatif
            const { response: putRes, result: putResult } = await requestAPI(`/fines/${fineId}`, {
                method: "PUT",
                body: JSON.stringify(payload)
            });
            
            if (!putRes.ok) {
                throw new Error(putResult?.message || "Gagal membayar denda");
            }
            return { success: true, data: putResult.data };
        }

        return { success: true, data: result.data };
    } catch (error) {
        console.error("Pay fine error:", error);
        return { success: false, error: error.message };
    }
}

// ADMIN: Hapus denda
async function deleteFine(fineId) {
    try {
        console.log("Menghapus denda ID:", fineId);
        
        const { response, result } = await requestAPI(`/fines/${fineId}`, {
            method: "DELETE"
        });

        console.log("Delete fine response:", response.status, result);

        if (!response.ok) {
            throw new Error(result?.message || "Gagal menghapus denda");
        }

        return { success: true };
    } catch (error) {
        console.error("Delete fine error:", error);
        return { success: false, error: error.message };
    }
}

async function createDamageFineAPI(loanId, amount, notes) {
    try {
        const payload = {
            loanId: loanId,
            amount: amount,
            reason: "kerusakan",
            description: notes
        };
        
        const { response, result } = await requestAPI("/fines", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            throw new Error(result?.message || "Gagal membuat denda");
        }

        return { success: true };
    } catch (error) {
        console.error("Create fine error:", error);
        return { success: false, error: error.message };
    }
}