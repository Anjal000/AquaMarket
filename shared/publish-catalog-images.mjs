import { readFile, writeFile } from 'node:fs/promises';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_UPLOAD_PRESET: preset } = process.env;
if (!cloud || !preset) throw Error('Configure CLOUDINARY_CLOUD_NAME and CLOUDINARY_UPLOAD_PRESET');

const seedFile = new URL('./products.json', import.meta.url);
const products = JSON.parse(await readFile(seedFile, 'utf8'));
initializeApp({ credential: applicationDefault() });
const db = getFirestore();
const live = new Map((await db.collection('products').get()).docs.map(doc => [doc.id, doc]));
const matchingProducts = products.filter(product => live.get(product.id)?.get('name') === product.name);

async function publish(product) {
  const snapshot = live.get(product.id);
  const existing = snapshot.get('image');
  if (existing) return existing;

  const file = await readFile(new URL(`../mobile/assets/products/${product.id}.jpg`, import.meta.url));
  const form = new FormData();
  form.append('file', new Blob([file], { type: 'image/jpeg' }), `${product.id}.jpg`);
  form.append('upload_preset', preset);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error(`Cloudinary upload HTTP ${response.status}`);
  const { secure_url: image } = await response.json();
  if (!image?.startsWith('https://')) throw Error('Cloudinary returned no HTTPS image');

  return db.runTransaction(async transaction => {
    const current = await transaction.get(snapshot.ref);
    if (current.get('name') !== product.name) throw Error('Live product changed during upload');
    if (current.get('image')) return current.get('image');
    transaction.update(snapshot.ref, { image, imageSource: 'AI-generated catalog illustration' });
    return image;
  });
}

try {
  let failures = 0;
  for (let start = 0; start < matchingProducts.length; start += 4) {
    const batch = matchingProducts.slice(start, start + 4);
    await Promise.all(batch.map(async product => {
      try {
        product.image = await publish(product);
      } catch (error) {
        failures++;
        console.error(`${product.id}: ${error.message}`);
      }
    }));
  }
  await writeFile(seedFile, `${JSON.stringify(products, null, 2)}\n`);
  console.log(`Verified ${matchingProducts.length - failures}/${products.length} matching live product images.`);
  if (failures || matchingProducts.length !== products.length) process.exitCode = 1;
} finally {
  await db.terminate();
}
