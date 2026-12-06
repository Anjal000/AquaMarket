// AquaMarket AI Automation
// Node.js 20+
// Cloudflare Workers AI + Groq + Cloudinary
// Generate a preview by default. The scheduled workflow passes --publish.

import { readFile, writeFile } from 'node:fs/promises';

const env = process.env;
const publish = process.argv.includes('--publish');
const checkInstagram = process.argv.includes('--check-instagram');
const loginType = env.META_LOGIN_TYPE?.trim() || 'facebook';
const graphHost = loginType === 'instagram' ? 'graph.instagram.com' : 'graph.facebook.com';
const graphBase = `https://${graphHost}/${env.META_API_VERSION}`;

if (publish || checkInstagram) {
  if (!['facebook', 'instagram'].includes(loginType)) {
    throw new Error('META_LOGIN_TYPE must be facebook or instagram');
  }
  if (!env.META_ACCESS_TOKEN?.trim()) throw new Error('Missing Instagram publishing setting: META_ACCESS_TOKEN');
  if (!/^v\d+\.\d+$/.test(env.META_API_VERSION ?? '')) {
    throw new Error('Set META_API_VERSION to a Graph API version such as v27.0');
  }
  if (loginType === 'facebook' || env.INSTAGRAM_USER_ID) {
    if (!/^\d+$/.test(env.INSTAGRAM_USER_ID ?? '')) throw new Error('INSTAGRAM_USER_ID must be a numeric account ID');
  }
}

const graphHeaders = { Authorization: `Bearer ${env.META_ACCESS_TOKEN}` };

async function getInstagramAccount() {
  const direct = loginType === 'instagram';
  const endpoint = direct ? 'me?fields=user_id,username' : `${env.INSTAGRAM_USER_ID}?fields=id,username`;
  const response = await checked(`${graphBase}/${endpoint}`, { headers: graphHeaders });
  const result = await response.json();
  const account = result.data?.[0] ?? result;
  const id = String(direct ? account.user_id ?? '' : account.id ?? '');
  if (!/^\d+$/.test(id) || !account.username) throw new Error('Instagram did not return a professional account');
  if (env.INSTAGRAM_USER_ID && env.INSTAGRAM_USER_ID !== id) {
    throw new Error('INSTAGRAM_USER_ID does not match the account returned by Meta');
  }
  return { id, username: account.username };
}

if (checkInstagram) {
  const account = await getInstagramAccount();
  console.log(`Authorized Instagram account: @${account.username} (ID ${account.id})`);
  process.exit(0);
}

// ==========================================
// 1. VALIDATE ENVIRONMENT VARIABLES
// ==========================================

const requiredKeys = [
  'GROQ_API_KEY',
  'CLOUDFLARE_ACCOUNT_ID',
  'IMAGE_ENDPOINT',
  'IMAGE_API_KEY',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_UPLOAD_PRESET'
];

for (const key of requiredKeys) {
  if (!env[key]?.trim()) {
    throw new Error(`Missing environment variable: ${key}`);
  }
}

console.log('Starting AquaMarket AI Automation...');
console.log(
  'Instagram publishing:',
  publish ? 'Enabled' : 'Preview'
);

// ==========================================
// 2. LOAD PRODUCT CATALOGUE
// ==========================================

const products = JSON.parse(
  await readFile(
    new URL('../shared/products.json', import.meta.url),
    'utf8'
  )
);

if (!Array.isArray(products) || products.length === 0) {
  throw new Error('Product catalogue is empty or invalid');
}

// Indian timezone
const dateParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).formatToParts(new Date());

const date = Object.fromEntries(
  dateParts.map(({ type, value }) => [type, value])
);

const day = `${date.year}-${date.month}-${date.day}`;

const stateFile = new URL(
  './last-post.json',
  import.meta.url
);

let previous = {};

try {
  previous = JSON.parse(
    await readFile(stateFile, 'utf8')
  );
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

// Prevent duplicate daily Instagram posts
if (publish && previous.day === day) {
  console.log('Already published today.');
  process.exit(0);
}

const instagramUserId = publish ? env.INSTAGRAM_USER_ID || (await getInstagramAccount()).id : undefined;

// ==========================================
// 3. SELECT DAILY PRODUCT
// ==========================================

const productIndex =
  Math.floor(
    Date.parse(`${day}T00:00:00Z`) / 86400000
  ) % products.length;

const p = products[productIndex];

console.log('Selected product:', p.name);

// ==========================================
// API REQUEST HELPER
// ==========================================

async function checked(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(120000)
  });

  if (!response.ok) {
    const error = await response.text();

    throw new Error(
      `API Error ${response.status}: ${error.slice(0, 500)}`
    );
  }

  return response;
}

// ==========================================
// 4. GENERATE CAPTION USING GROQ
// ==========================================

console.log('\nGenerating AI caption...');

const captionResponse = await checked(
  'https://api.groq.com/openai/v1/chat/completions',
  {
    method: 'POST',

    headers: {
      Authorization: `Bearer ${env.GROQ_API_KEY}`,
      'Content-Type': 'application/json'
    },

    body: JSON.stringify({
      model: env.GROQ_MODEL || 'llama-3.3-70b-versatile',

      messages: [
        {
          role: 'user',

          content: `
            Write a short Instagram marketing caption.

            Product: ${p.name}
            Brand: AquaMarket

            Requirements:
            - Engaging and professional.
            - Include exactly 5 relevant hashtags.
            - Keep it short and natural.
            - Avoid unsupported health claims.
            - Do not invent discounts or certifications.
            - Return only the caption and hashtags.
          `
        }
      ],

      temperature: 0.7,
      max_tokens: 250
    })
  }
);

const captionData = await captionResponse.json();

const caption =
  captionData.choices?.[0]?.message?.content?.trim();

if (!caption) {
  throw new Error('Groq failed to generate caption');
}

console.log('Caption generated successfully!');
console.log(caption);

// ==========================================
// 5. GENERATE IMAGE USING CLOUDFLARE
// ==========================================

console.log(
  '\nGenerating AI product image using Cloudflare...'
);

const prompt = `
  Photorealistic ecommerce product photograph
  of ${p.name}.

  Accurate physical representation of the product,
  realistic materials and proportions,
  clean white studio background,
  premium commercial product photography,
  soft shadows,
  professional studio lighting,
  centered product,
  square composition,
  high detail,
  no text,
  no watermark,
  no people.
`;

const imageEndpoint =
  `https://api.cloudflare.com/client/v4/accounts/` +
  `${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/` +
  `${env.IMAGE_ENDPOINT}`;

const imageResponse = await checked(
  imageEndpoint,
  {
    method: 'POST',

    headers: {
      Authorization: `Bearer ${env.IMAGE_API_KEY}`,
      'Content-Type': 'application/json'
    },

    body: JSON.stringify({
      prompt,
      steps: 4
    })
  }
);

const imageData = await imageResponse.json();

if (!imageData.success || !imageData.result?.image) {
  throw new Error(
    `Cloudflare image generation failed: ${
      JSON.stringify(imageData.errors || imageData)
    }`
  );
}

// Convert Base64 image into binary data
const imageBuffer = Buffer.from(
  imageData.result.image,
  'base64'
);

if (imageBuffer.length === 0) {
  throw new Error('Generated image is empty');
}

// Detect the image format
const isPng =
  imageBuffer.subarray(0, 8).equals(
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  );

const isJpeg =
  imageBuffer[0] === 0xff &&
  imageBuffer[1] === 0xd8;

const isWebp =
  imageBuffer.toString('ascii', 0, 4) === 'RIFF' &&
  imageBuffer.toString('ascii', 8, 12) === 'WEBP';

if (!isPng && !isJpeg && !isWebp) {
  throw new Error('Cloudflare returned an unknown image format');
}

const extension = isPng ? 'png' : isWebp ? 'webp' : 'jpg';

const imageBlob = new Blob(
  [imageBuffer],
  {
    type: isPng
      ? 'image/png'
      : isWebp
        ? 'image/webp'
        : 'image/jpeg'
  }
);

console.log('AI image generated successfully!');

// Save image locally
const imageFileName = `generated-product.${extension}`;

await writeFile(
  new URL(`./${imageFileName}`, import.meta.url),
  imageBuffer
);

console.log(`Image saved locally: ${imageFileName}`);

// ==========================================
// 6. UPLOAD IMAGE TO CLOUDINARY
// ==========================================

console.log('\nUploading image to Cloudinary...');

const form = new FormData();

form.append(
  'file',
  imageBlob,
  imageFileName
);

form.append(
  'upload_preset',
  env.CLOUDINARY_UPLOAD_PRESET
);

const uploadResponse = await checked(
  `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
  {
    method: 'POST',
    body: form
  }
);

const hosted = await uploadResponse.json();

if (!hosted.secure_url) {
  throw new Error('Cloudinary upload failed');
}

// JPEG delivery for Instagram compatibility
const imageUrl = hosted.secure_url.replace(
  '/image/upload/',
  '/image/upload/f_jpg/'
);

console.log('Image uploaded successfully!');
console.log('Image URL:', imageUrl);

// ==========================================
// 7. SAVE GENERATED CONTENT
// ==========================================

const generatedContent = {
  day,
  productId: p.id,
  productName: p.name,
  caption,
  imageUrl,
  localImage: imageFileName,
  imageProvider: 'Cloudflare Workers AI',
  imageModel: env.IMAGE_ENDPOINT,
  captionProvider: 'Groq',
  generatedAt: new Date().toISOString(),
  published: false
};

const contentFile = new URL(
  './generated-content.json',
  import.meta.url
);

await writeFile(
  contentFile,
  JSON.stringify(generatedContent, null, 2)
);

console.log(
  'Content saved to generated-content.json'
);

// ==========================================
// 8. SKIP INSTAGRAM IF NOT CONFIGURED
// ==========================================

if (!publish) {
  console.log('\n========================================');
  console.log('AI CONTENT GENERATION COMPLETED');
  console.log('========================================');

  console.log('\nProduct:', p.name);
  console.log('\nCaption:', caption);
  console.log('\nImage URL:', imageUrl);

  console.log('\nInstagram publishing skipped.');
  console.log('Preview complete. The scheduled workflow uses --publish.');
  console.log('Generated content is ready for publishing.');

  process.exit(0);
}

// ==========================================
// 9. INSTAGRAM PUBLISHING
// ==========================================

console.log('\nPublishing to Instagram...');

const base = `${graphBase}/${instagramUserId}`;

async function post(path, fields) {
  const response = await checked(
    `${base}/${path}`,
    {
      method: 'POST',
      headers: graphHeaders,
      body: new URLSearchParams(fields)
    }
  );

  return response.json();
}

// Create media container
const media = await post('media', {
  image_url: imageUrl,
  caption
});

if (!media.id) {
  throw new Error('Instagram media creation failed');
}

console.log('Media container created:', media.id);

// Wait for Instagram image processing
let mediaReady = false;

for (let attempt = 0; attempt < 12; attempt++) {

  const statusUrl = new URL(`${graphBase}/${media.id}`);

  statusUrl.searchParams.set(
    'fields',
    'status_code'
  );

  const statusResponse = await checked(statusUrl, { headers: graphHeaders });

  const status = await statusResponse.json();

  console.log(
    `Instagram processing: ${status.status_code}`
  );

  if (status.status_code === 'FINISHED') {
    mediaReady = true;
    break;
  }

  if (
    status.status_code === 'ERROR' ||
    status.status_code === 'EXPIRED'
  ) {
    throw new Error(
      `Instagram processing failed: ${status.status_code}`
    );
  }

  await new Promise(
    resolve => setTimeout(resolve, 5000)
  );
}

if (!mediaReady) {
  throw new Error('Instagram media processing timed out');
}

// Publish media
const published = await post('media_publish', {
  creation_id: media.id
});

if (!published.id) {
  throw new Error('Instagram publishing failed');
}

// ==========================================
// 10. SAVE PUBLISHING STATE
// ==========================================

await writeFile(
  stateFile,
  JSON.stringify(
    {
      day,
      id: published.id,
      product: p.id,
      publishedAt: new Date().toISOString()
    },
    null,
    2
  )
);

generatedContent.published = true;
generatedContent.instagramPostId = published.id;

await writeFile(
  contentFile,
  JSON.stringify(generatedContent, null, 2)
);

console.log('\n========================================');
console.log('INSTAGRAM POST PUBLISHED SUCCESSFULLY');
console.log('========================================');

console.log('Instagram Post ID:', published.id);
console.log('Product:', p.name);
console.log('Image URL:', imageUrl);
