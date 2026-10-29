const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');

function getDirSize(dir) {
    let size = 0;
    try {
        const files = fs.readdirSync(dir);
        for (const file of files) {
            const filePath = path.join(dir, file);
            const stat = fs.statSync(filePath);
            if (stat.isDirectory()) {
                size += getDirSize(filePath);
            } else {
                size += stat.size;
            }
        }
    } catch (e) {
        // Skip directories we can't access
    }
    return size;
}

const dirs = fs.readdirSync(root).filter(f => {
    const fullPath = path.join(root, f);
    return fs.statSync(fullPath).isDirectory();
});

const results = dirs.map(dir => {
    const fullPath = path.join(root, dir);
    const size = getDirSize(fullPath);
    return {
        name: dir,
        sizeGB: (size / 1024 / 1024 / 1024).toFixed(2)
    };
});

results.sort((a, b) => b.sizeGB - a.sizeGB);

console.log('=== Largest Directories ===');
results.slice(0, 20).forEach(r => {
    console.log(`${r.name}: ${r.sizeGB} GB`);
});
