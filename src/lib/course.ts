export interface Course {
  id: string;
  title: string;
  slug: string;
  description: string;
  short_description: string;
  thumbnail_url: string;
  price: number; // Stored in paise.
  drive_link: string;
  is_published: boolean;
  category: string;
  created_at: string;
  curriculum: { title: string; lessons: string[] }[];
  highlights: string[];
}

export function formatPrice(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN")}`;
}

export const formatRevenue = formatPrice;
