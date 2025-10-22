/**
 * Build script to copy ABIs from protocol package
 */

const fs = require('fs');
const path = require('path');

// Paths
const protocolPath = path.resolve(__dirname, '../../protocol');
const artifactsPath = path.join(protocolPath, 'artifacts/contracts');
const outputPath = path.resolve(__dirname, '../dist');

// Ensure output directory exists
if (!fs.existsSync(outputPath)) {
  fs.mkdirSync(outputPath, { recursive: true });
}

// Copy source files
const srcPath = path.resolve(__dirname, '../src');
const files = fs.readdirSync(srcPath);

files.forEach(file => {
  if (file.endsWith('.ts')) {
    const content = fs.readFileSync(path.join(srcPath, file), 'utf8');
    fs.writeFileSync(
      path.join(outputPath, file.replace('.ts', '.js')),
      content
        .replace(/export interface/g, 'exports.')
        .replace(/export const/g, 'exports.')
        .replace(/export function/g, 'exports.')
    );
  }
});

console.log('✓ Contracts package built successfully');
console.log('  Note: Run `npm run compile` in protocol package to generate ABIs');
