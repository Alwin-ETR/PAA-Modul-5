let currentUser = null;
let allBooksCache = [];

window.onload = async () => {
    try {
        if (!isLoggedIn()) {
            window.location.href = "login.html";
            return;
        }

        currentUser = getCurrentUser();

        if (!currentUser) {
            logout();
            return;
        }

        document.getElementById("userName").innerHTML =
            `👋 Halo, ${currentUser.name || currentUser.email} ${currentUser.role === "admin" ? "(Admin)" : "(Member)"}`;

        // Tampilkan panel sesuai role
        if (currentUser.role === "admin") {
            const adminPanel = document.getElementById("adminPanel");
            if (adminPanel) adminPanel.style.display = "flex";
        } else {
            const memberPanel = document.getElementById("memberPanel");
            if (memberPanel) memberPanel.style.display = "flex";
        }

        await loadBooks();
        await loadMyLoans();

    } catch (err) {
        console.error(err);
        const booksList = document.getElementById("booksList");
        if (booksList) {
            booksList.innerHTML = `<div class="empty-state">❌ Gagal load dashboard: ${err.message}</div>`;
        }
    }
};

async function loadBooks() {
    try {
        const books = await getBooks();
        allBooksCache = Array.isArray(books) ? books : [];
        renderBooks(allBooksCache);
        updateStats();
    } catch (err) {
        console.log(err);
        renderBooks([]);
    }
}

function updateStats() {
    const totalBooks = allBooksCache.length;
    const totalStock = allBooksCache.reduce((sum, b) => sum + (b.availableCopies || b.totalCopies || 0), 0);
    const lowStock = allBooksCache.filter(b => (b.availableCopies || b.totalCopies || 0) < 3).length;
    
    const statsHtml = `
        <div class="stat-card">
            <div class="number">${totalBooks}</div>
            <div class="label">Total Judul Buku</div>
        </div>
        <div class="stat-card">
            <div class="number">${totalStock}</div>
            <div class="label">Total Stok Buku</div>
        </div>
        <div class="stat-card">
            <div class="number">${lowStock}</div>
            <div class="label">Stok Menipis (&lt;3)</div>
        </div>
    `;
    const statsGrid = document.getElementById("statsGrid");
    if (statsGrid) statsGrid.innerHTML = statsHtml;
}

function renderBooks(books) {
    const container = document.getElementById("booksList");
    if (!container) return;

    if (!books.length) {
        container.innerHTML = `<div class="empty-state">📚 Belum ada buku di perpustakaan</div>`;
        return;
    }

    container.innerHTML = books.map(book => {
        const id = book._id || book.id;
        const available = book.availableCopies ?? book.totalCopies ?? 0;

        return `
            <div class="card">
                <h3>📖 ${escapeHtml(book.title)}</h3>
                <p>✍️ ${escapeHtml(book.author)}</p>
                <p>📚 ${escapeHtml(book.category || "Umum")}</p>
                <div class="category">ISBN: ${book.isbn || '-'}</div>

                <div class="tag ${available > 0 ? 'tag-available' : 'tag-outofstock'}">
                    ${available > 0 ? `✅ Tersedia: ${available}` : "❌ Stok Habis"}
                </div>

                <div class="action">
                    ${currentUser && currentUser.role === "admin" ? `
                        <button class="btn btn-primary btn-sm" onclick="openEditModal('${id}', '${escapeHtml(book.title)}', '${escapeHtml(book.author)}', '${book.category || "fiction"}', ${book.totalCopies || 0})">✏️ Edit</button>
                        <button class="btn btn-danger btn-sm" onclick="hapusBuku('${id}')">🗑️ Hapus</button>
                    ` : `
                        ${available > 0 ? 
                            `<button class="btn btn-primary btn-sm" onclick="pinjamBuku('${id}')">📖 Pinjam Buku</button>` : 
                            `<button class="btn btn-secondary btn-sm" disabled style="opacity:0.5">❌ Habis</button>`
                        }
                    `}
                </div>
            </div>
        `;
    }).join("");
}

function escapeHtml(text) {
    if (!text) return "";
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

// ==================== MODAL EDIT BUKU ====================
function openEditModal(bookId, title, author, category, stock) {
    document.getElementById("editBookId").value = bookId;
    document.getElementById("editTitle").value = title;
    document.getElementById("editAuthor").value = author;
    document.getElementById("editCategory").value = category;
    document.getElementById("editStock").value = stock;
    document.getElementById("editBookModal").style.display = "flex";
    document.getElementById("editMsg").innerHTML = "";
}

function closeEditModal() {
    document.getElementById("editBookModal").style.display = "none";
}

// Submit edit buku via modal
document.addEventListener("DOMContentLoaded", function() {
    const editForm = document.getElementById("editBookForm");
    if (editForm) {
        editForm.addEventListener("submit", async function(e) {
            e.preventDefault();
            
            const bookId = document.getElementById("editBookId").value;
            const title = document.getElementById("editTitle").value.trim();
            const author = document.getElementById("editAuthor").value.trim();
            const category = document.getElementById("editCategory").value;
            const stock = parseInt(document.getElementById("editStock").value);
            
            const msgDiv = document.getElementById("editMsg");
            msgDiv.innerHTML = "<span style='color:#fbbf24'>⏳ Menyimpan perubahan...</span>";
            
            const result = await updateBook(bookId, {
                title: title,
                author: author,
                category: category,
                totalCopies: stock
            });
            
            if (result.success) {
                msgDiv.innerHTML = "<span style='color:#4ade80'>✅ Buku berhasil diupdate!</span>";
                setTimeout(() => {
                    closeEditModal();
                    loadBooks();
                }, 1500);
            } else {
                msgDiv.innerHTML = `<span style='color:#f87171'>❌ Gagal: ${result.error}</span>`;
            }
        });
    }
});

// ==================== PINJAM BUKU ====================
async function pinjamBuku(bookId) {
    const buku = allBooksCache.find(b => (b._id || b.id) === bookId);
    if (!buku) {
        alert("❌ Data buku tidak ditemukan.");
        return;
    }
    const stokTersedia = buku.availableCopies ?? buku.totalCopies ?? 0;
    if (stokTersedia <= 0) {
        alert(`❌ Buku "${buku.title}" sedang habis. Silakan coba lain waktu.`);
        return;
    }

    showDurationModal(bookId, buku.title);
}

function showDurationModal(bookId, bookTitle) {
    const modalHtml = `
        <div id="durationModal" class="modal">
            <div class="modal-content" style="max-width: 400px;">
                <h2>📖 Pinjam Buku</h2>
                <p><strong>Buku:</strong> ${bookTitle}</p>
                
                <div class="input-group" style="margin: 20px 0;">
                    <label>⏱️ DURASI PEMINJAMAN (HARI)</label>
                    <input type="number" id="loanDuration" min="1" max="7" value="7" style="width:100%; padding:12px; border-radius:12px; background:#1a1a1a; border:1px solid #333; color:white;">
                    <small id="durationWarning" style="color:#9ca3af; display:block; margin-top:5px;">Maksimal 7 hari peminjaman</small>
                </div>
                
                <div style="display:flex; gap:10px; margin-top:20px;">
                    <button class="btn btn-primary" id="confirmPinjamBtn" onclick="confirmPinjam('${bookId}')">✅ Konfirmasi Pinjam</button>
                    <button class="btn btn-secondary" onclick="document.getElementById('durationModal').remove()">Batal</button>
                </div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML("beforeend", modalHtml);
    
    const durationInput = document.getElementById("loanDuration");
    if (durationInput) {
        durationInput.addEventListener("input", function() { validateDurationInput(); });
        durationInput.addEventListener("change", function() { validateDurationInput(); });
    }
    validateDurationInput();
}

window.validateDurationInput = function() {
    const input = document.getElementById("loanDuration");
    const warningSpan = document.getElementById("durationWarning");
    const confirmBtn = document.getElementById("confirmPinjamBtn");
    
    if (!input || !warningSpan || !confirmBtn) return;
    
    let value = parseInt(input.value);
    
    if (isNaN(value) || input.value === "") {
        warningSpan.innerHTML = "❌ Harus diisi dengan angka!";
        warningSpan.style.color = "#f87171";
        confirmBtn.disabled = true;
        confirmBtn.style.opacity = "0.5";
        confirmBtn.style.cursor = "not-allowed";
        return;
    }
    
    if (value < 1) {
        warningSpan.innerHTML = "❌ Durasi minimal 1 hari!";
        warningSpan.style.color = "#f87171";
        confirmBtn.disabled = true;
    } else if (value > 7) {
        warningSpan.innerHTML = "❌ Durasi maksimal 7 hari!";
        warningSpan.style.color = "#f87171";
        confirmBtn.disabled = true;
    } else {
        warningSpan.innerHTML = "✅ Durasi valid";
        warningSpan.style.color = "#4ade80";
        confirmBtn.disabled = false;
        confirmBtn.style.opacity = "1";
        confirmBtn.style.cursor = "pointer";
    }
};

window.confirmPinjam = async function(bookId) {
    const durationInput = document.getElementById("loanDuration");
    if (!durationInput) {
        alert("❌ Terjadi kesalahan, silakan coba lagi.");
        return;
    }
    
    const duration = parseInt(durationInput.value);
    if (isNaN(duration) || duration < 1) {
        alert("❌ Durasi minimal 1 hari!");
        return;
    }
    if (duration > 7) {
        alert("❌ Durasi maksimal 7 hari!");
        return;
    }
    
    document.getElementById("durationModal")?.remove();
    
    const buku = allBooksCache.find(b => (b._id || b.id) === bookId);
    if (!buku) {
        alert("❌ Data buku tidak ditemukan.");
        return;
    }
    const stokTersedia = buku.availableCopies ?? buku.totalCopies ?? 0;
    if (stokTersedia <= 0) {
        alert(`❌ Buku "${buku.title}" sedang habis. Silakan coba lain waktu.`);
        return;
    }
    
    const loadingMsg = document.createElement("div");
    loadingMsg.className = "modal";
    loadingMsg.innerHTML = `<div class="modal-content" style="max-width:300px; text-align:center"><p>⏳ Memproses peminjaman...</p></div>`;
    document.body.appendChild(loadingMsg);
    
    const result = await borrowBookWithDuration(bookId, duration);
    loadingMsg.remove();
    
    if (result.success) {
        alert(`✅ Berhasil meminjam "${buku.title}"!\n📅 Durasi: ${duration} hari\n📅 Batas kembali: ${result.dueDate}\n⚠️ Kembalikan tepat waktu!`);
        await loadBooks();
        await loadMyLoans();
    } else {
        let pesan = result.error;
        if (pesan.toLowerCase().includes("sudah meminjam")) {
            pesan = `Anda sudah meminjam buku "${buku.title}" saat ini.`;
        } else if (pesan.includes("limit")) {
            pesan = "Batas maksimal pinjam (3 buku) tercapai.";
        } else if (pesan.includes("denda")) {
            pesan = "Anda memiliki denda yang belum dibayar.";
        }
        alert(`❌ Gagal meminjam: ${pesan}`);
    }
};

async function loadMyLoans() {
    try {
        const loans = await getLoans();
        const user = getCurrentUser();
        const userId = user?.id || user?._id;
        
        const myLoans = loans.filter(l => l.member?._id === userId || l.userId === userId || l.user?._id === userId);
        const activeLoans = myLoans.filter(l => l.status === "borrowed");
        
        const loansInfo = document.getElementById("loansInfo");
        if (loansInfo) {
            if (activeLoans.length === 0) {
                loansInfo.style.display = "none";
            } else {
                loansInfo.style.display = "block";
                loansInfo.innerHTML = `
                    <h3>📚 Buku yang Sedang Dipinjam (${activeLoans.length}/3)</h3>
                    ${activeLoans.map(loan => {
                        const dueDate = new Date(loan.dueDate);
                        const isOverdue = dueDate < new Date();
                        return `
                            <div class="loan-item" style="border-left: 3px solid ${isOverdue ? '#ef4444' : '#fbbf24'}">
                                <div class="loan-info">
                                    <div class="loan-title">📖 ${loan.book?.title || "Buku"}</div>
                                    <div class="loan-date">📅 Pinjam: ${new Date(loan.loanDate || loan.borrowDate).toLocaleDateString()}</div>
                                    <div class="loan-date">⏰ Batas: ${dueDate.toLocaleDateString()}</div>
                                    ${isOverdue ? '<div class="loan-status-overdue">⚠️ TERLAMBAT! Segera kembalikan.</div>' : ''}
                                </div>
                                <button class="btn btn-primary btn-sm" onclick="kembalikanBuku('${loan._id}')">↩️ Kembalikan</button>
                            </div>
                        `;
                    }).join('')}
                `;
            }
        }
        return activeLoans;
    } catch (error) {
        console.error("Load my loans error:", error);
        return [];
    }
}

async function kembalikanBuku(loanId) {
    const result = await returnBook(loanId);
    
    if (result.success) {
        const fine = result.data?.fine;
        if (fine && fine.amount > 0) {
            alert(`⚠️ Buku dikembalikan TERLAMBAT!\n💸 Denda: Rp ${fine.amount.toLocaleString()}\n📝 Silakan bayar denda di menu "Denda".`);
        } else {
            alert("✅ Buku berhasil dikembalikan. Terima kasih!");
        }
        await loadBooks();
        await loadMyLoans();
        document.getElementById("loansModal")?.remove();
        document.getElementById("myLoansModal")?.remove();
    } else {
        alert(`❌ Gagal mengembalikan: ${result.error}`);
    }
}

async function hapusBuku(id) {
    if (!confirm("⚠️ Yakin ingin menghapus buku ini?")) return;
    const result = await deleteBookAPI(id);
    if (result.success) {
        alert("✅ Buku berhasil dihapus");
        await loadBooks();
    } else {
        alert(`❌ Gagal hapus: ${result.error}`);
    }
}

window.searchBooks = function() {
    const keyword = document.getElementById("searchInput")?.value.toLowerCase();
    if (!keyword) {
        renderBooks(allBooksCache);
        return;
    }
    const filtered = allBooksCache.filter(book => 
        book.title?.toLowerCase().includes(keyword) || 
        book.author?.toLowerCase().includes(keyword)
    );
    renderBooks(filtered);
};

window.refreshBooks = async function() {
    const refreshBtn = document.querySelector(".btn-secondary[onclick='refreshBooks()']");
    const originalText = refreshBtn?.innerHTML || "🔄 Refresh";
    
    // Ubah teks tombol jadi loading
    if (refreshBtn) {
        refreshBtn.innerHTML = '<span class="loading-spinner"></span> Memuat...';
        refreshBtn.disabled = true;
    }
    
    document.getElementById("searchInput").value = "";
    await loadBooks();
    
    // Kembalikan teks tombol
    if (refreshBtn) {
        refreshBtn.innerHTML = originalText;
        refreshBtn.disabled = false;
    }
    
    // Tampilkan notifikasi sukses
    const msgDiv = document.createElement("div");
    msgDiv.style.position = "fixed";
    msgDiv.style.bottom = "20px";
    msgDiv.style.right = "20px";
    msgDiv.style.backgroundColor = "#4ade80";
    msgDiv.style.color = "#0a0a0a";
    msgDiv.style.padding = "10px 20px";
    msgDiv.style.borderRadius = "12px";
    msgDiv.style.fontWeight = "bold";
    msgDiv.style.zIndex = "999";
    msgDiv.style.boxShadow = "0 4px 12px rgba(0,0,0,0.2)";
    msgDiv.innerHTML = "✅ Data berhasil di-refresh!";
    document.body.appendChild(msgDiv);
    
    setTimeout(() => msgDiv.remove(), 2000);
};

window.pinjamBuku = pinjamBuku;
window.kembalikanBuku = kembalikanBuku;
window.hapusBuku = hapusBuku;
window.loadBooks = loadBooks;
window.openEditModal = openEditModal;
window.closeEditModal = closeEditModal;