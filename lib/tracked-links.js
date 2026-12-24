// Every place where we put a tagged link to scndhand.com. /admin/stats lists these even
// before anyone has clicked, with a Copy button. Tags must match [a-z0-9._-].
const link = (tag, where, what) => ({ tag, where, what, url: `https://www.scndhand.com/?from=${tag}` });

export const TRACKED_LINKS = [
  link('linkedin-profile', 'LinkedIn', 'Website on your profile'),
  link('linkedin-post', 'LinkedIn', 'Posts about ScndHand'),
  link('instagram-bio', 'Instagram', 'Link in the profile'),
  link('instagram-story', 'Instagram', 'Link sticker in stories'),
  link('x-profile', 'X', 'Website on the profile'),
  link('whatsapp', 'WhatsApp', 'Links you send to people'),
  link('email-signature', 'Email', 'Signature'),
  link('email-beta-invite', 'Email', 'Beta invitations'),
  link('github', 'GitHub', 'Website on the repo and profile'),
  link('product-hunt', 'Launch sites', 'Product Hunt'),
  link('reddit', 'Communities', 'Reddit posts and comments'),
  link('qr', 'In person', 'QR code (slides, cards, stickers)'),
];
