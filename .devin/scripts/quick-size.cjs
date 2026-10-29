const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');

function getDirSize(dir) {
    let size = 0;
    let count = 0;
    try {
        const files = fs.readdirSync(dir);
        for (const file of files) {
            const filePath = path.join(dir, file);
            const stat = fs.statSync(filePath);
            if (stat.isDirectory()) {
                const result = getDirSize(filePath);
                size += result.size;
                count += result.count;
            } else {
                size += stat.size;
                count++;
            }
        }
    } catch (e) {
        // Skip directories we can't access
    }
    return { size, count };
}

const result = getDirSize(root);
const sizeGB = (result.size / 1024 / 1024 / 1024).toFixed(2);

console.log(`Files: ${result.count}`);
console.log(`Size: ${sizeGB} GB`);
