import { dbPublic } from './api.js';
export async function loadPublic() {
  const [settings, products, slides, gallery] = await Promise.all([
    dbPublic('site_content?id=eq.1&select=*'),
    dbPublic('products?published=eq.true&select=id,name,name_en,category,description,image_url,availability,price_minor,featured&order=name.asc'),
    dbPublic('home_slides?published=eq.true&order=id'),
    dbPublic('gallery?published=eq.true&select=id,caption,image_url&order=updated_at.desc')
  ]);
  return {content:settings[0] ?? {},products,gallery,slides};
}
