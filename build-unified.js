const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('--- [BUILD] Compiling Tailwind CSS ---');
try {
    execSync('npx tailwindcss -i frontend/input.css -o frontend/style.min.css --minify', { stdio: 'inherit' });
} catch (e) {
    console.error('Tailwind build error:', e.message);
}

const rootDir = path.resolve(__dirname);
const publicDir = path.join(rootDir, 'public');

if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
}

function copyRecursive(src, dest) {
    if (!fs.existsSync(src)) return;
    const stat = fs.statSync(src);
    if (stat.isDirectory()) {
        if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
        for (const child of fs.readdirSync(src)) {
            copyRecursive(path.join(src, child), path.join(dest, child));
        }
    } else {
        fs.copyFileSync(src, dest);
    }
}

console.log('--- [BUILD] Packaging public directory for Vercel CDN ---');

// 1. Copy frontend assets to public
copyRecursive(path.join(rootDir, 'frontend'), publicDir);

// 2. Copy admin-frontend to public/admin-frontend
copyRecursive(path.join(rootDir, 'admin-frontend'), path.join(publicDir, 'admin-frontend'));

// 3. Copy admin.html to public/admin.html and public/admin/index.html
const adminHtmlSrc = path.join(rootDir, 'admin-frontend', 'admin.html');
if (fs.existsSync(adminHtmlSrc)) {
    fs.copyFileSync(adminHtmlSrc, path.join(publicDir, 'admin.html'));
    const adminSubdir = path.join(publicDir, 'admin');
    if (!fs.existsSync(adminSubdir)) fs.mkdirSync(adminSubdir, { recursive: true });
    fs.copyFileSync(adminHtmlSrc, path.join(adminSubdir, 'index.html'));
}

// Inject public API configuration into frontend HTML
const apiBaseUrl = process.env.VITE_API_BASE_URL;

if (apiBaseUrl) {
    const pages = [
        'index.html',
        'admin.html',
        'admin/index.html',
        'admin-frontend/index.html',
        'admin-frontend/admin.html'
    ];

    const safeUrl = JSON.stringify(apiBaseUrl)
        .replace(/</g, '\\u003c');

    const config = `<script>
        window.VITE_API_BASE_URL = ${safeUrl};
    </script>`;

    for (const page of pages) {
        const filePath = path.join(publicDir, page);
        if (fs.existsSync(filePath)) {
            let html = fs.readFileSync(filePath, 'utf8');
            if (html.includes('</head>')) {
                html = html.replace('</head>', `${config}\n</head>`);
            } else {
                html = `${config}\n${html}`;
            }
            fs.writeFileSync(filePath, html, 'utf8');
        }
    }
}

// 4. Generate backend/gallery-manifest.json for isolated backend service
const galleryDir = path.join(rootDir, 'frontend', 'assets', process.env.GALLERY_FOLDER || 'our work');
if (fs.existsSync(galleryDir)) {
    const galleryFiles = fs.readdirSync(galleryDir)
        .filter(f => /\.(jpg|jpeg|png|gif|webp)$/i.test(f))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    fs.writeFileSync(
        path.join(rootDir, 'backend', 'gallery-manifest.json'),
        JSON.stringify(galleryFiles, null, 2)
    );
}

console.log('--- [BUILD] Unified build complete! ---');

