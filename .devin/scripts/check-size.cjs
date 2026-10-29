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

// Get size of root
const size = getDirSize(root);
const sizeGB = (size / 1024 / 1024 / 1024).toFixed(2);

console.log(`Total repository size: ${sizeGB} GB`);

// Check target directories
const targetDirs = [
    'rust-sidecar/target',
    'rust-sidecar-core/target',
    'rust-media-sidecar/target',
    'rust-autonomous-sidecar/target',
    'rust-prediction-sidecar/target',
    'rust-dev-core-gateway/target',
    'rust-shared-modules/target',
    'node_modules',
    '.next',
    'build',
    'dist'
];

console.log('\n=== Build directories ===');
targetDirs.forEach(dir => {
    const fullPath = path.join(root, dir);
    if (fs.existsSync(fullPath)) {
        const dirSize = getDirSize(fullPath);
        const dirSizeGB = (dirSize / 1024 / 1024 / 1024).toFixed(2);
        console.log(`${dir}: ${dirSizeGB} GB`);
    } else {
        console.log(`${dir}: not found`);
    }
});
