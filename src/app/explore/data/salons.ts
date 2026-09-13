export interface AvailabilitySlot {
  time: string;
  available: boolean;
}

export interface Salon {
  id: string;
  name: string;
  image: string;
  imageAlt: string;
  rating: number;
  reviewCount: number;
  location: string;
  city: string;
  distance: string;
  distanceKm: number;
  startingPrice: number;
  priceRange: '₹' | '₹₹' | '₹₹₹';
  isOpen: boolean;
  closingTime: string;
  tags: string[];
  services: string[];
  badge?: 'Popular' | 'Top Rated' | '20% OFF' | 'New';
  featured?: boolean;
  verified?: boolean;
  businessType: string;
  availabilitySlots: AvailabilitySlot[];
  genderServed: 'Men' | 'Women' | 'Unisex';
}

export const mockSalons: Salon[] = [
{
  id: 's1',
  name: 'The Art of Cutting Edge',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_1686997c0-1772995194076.png",
  imageAlt: 'Modern premium salon interior with sleek black styling chairs, warm pendant lighting and marble countertops',
  rating: 4.9,
  reviewCount: 238,
  location: 'Patia, Bhubaneswar',
  city: 'Bhubaneswar',
  distance: '1.2 km',
  distanceKm: 1.2,
  startingPrice: 299,
  priceRange: '₹',
  isOpen: true,
  closingTime: '8:30 PM',
  tags: ["Men's Haircut", 'Beard Styling', 'Hair Colour'],
  services: ['Haircut', 'Beard', 'Hair Colour'],
  badge: 'Popular',
  verified: true,
  businessType: 'Unisex Salon',
  availabilitySlots: [
  { time: '2:30 PM', available: true },
  { time: '3:15 PM', available: true },
  { time: '4:00 PM', available: true }],

  genderServed: 'Unisex'
},
{
  id: 's2',
  name: 'Studio Élan',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_19444a33a-1772286531362.png",
  imageAlt: 'Elegant French-inspired hair studio with cream walls, gold fixtures and natural light flooding through large windows',
  rating: 4.8,
  reviewCount: 156,
  location: 'Chandrasekharpur, Bhubaneswar',
  city: 'Bhubaneswar',
  distance: '2.1 km',
  distanceKm: 2.1,
  startingPrice: 399,
  priceRange: '₹₹',
  isOpen: true,
  closingTime: '9:00 PM',
  tags: ['Hair Styling', 'Balayage', 'Keratin'],
  services: ['Hair Styling', 'Hair Colour'],
  badge: 'Top Rated',
  featured: true,
  verified: true,
  businessType: 'Studio',
  availabilitySlots: [
  { time: '11:00 AM', available: true },
  { time: '1:30 PM', available: true },
  { time: '3:45 PM', available: true }],

  genderServed: 'Women'
},
{
  id: 's3',
  name: "The Gentlemen's Room",
  image: "https://images.unsplash.com/photo-1572663459735-75425e957ab9",
  imageAlt: 'Classic barbershop with vintage leather chairs, dark wood paneling, antique mirrors and warm Edison bulb lighting',
  rating: 4.7,
  reviewCount: 312,
  location: 'Patia, Bhubaneswar',
  city: 'Bhubaneswar',
  distance: '900 m',
  distanceKm: 0.9,
  startingPrice: 249,
  priceRange: '₹',
  isOpen: true,
  closingTime: '8:00 PM',
  tags: ["Men's Haircut", 'Beard Trim', 'Hot Towel Shave'],
  services: ['Haircut', 'Beard'],
  verified: true,
  businessType: "Men's Salon",
  availabilitySlots: [
  { time: '2:00 PM', available: true },
  { time: '2:45 PM', available: true },
  { time: '5:30 PM', available: true }],

  genderServed: 'Men'
},
{
  id: 's4',
  name: 'Aura Beauty Studio',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_1f3a63170-1773179535238.png",
  imageAlt: 'Luxurious beauty studio with rose gold accents, plush seating, professional makeup stations and soft ambient lighting',
  rating: 4.9,
  reviewCount: 189,
  location: 'Jaydev Vihar, Bhubaneswar',
  city: 'Bhubaneswar',
  distance: '3.4 km',
  distanceKm: 3.4,
  startingPrice: 499,
  priceRange: '₹₹',
  isOpen: true,
  closingTime: '7:30 PM',
  tags: ['Facial', 'Makeup', 'Skin Care'],
  services: ['Facial', 'Makeup'],
  badge: 'Top Rated',
  verified: true,
  businessType: 'Beauty Parlour',
  availabilitySlots: [
  { time: '12:00 PM', available: true },
  { time: '3:00 PM', available: true },
  { time: '5:15 PM', available: true }],

  genderServed: 'Women'
},
{
  id: 's5',
  name: 'Maison Hair & Beauty',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_168885454-1783690668478.png",
  imageAlt: 'Chic Parisian-style salon with white marble floors, brass fixtures, lush green plants and floor-to-ceiling mirrors',
  rating: 4.8,
  reviewCount: 96,
  location: 'Saheed Nagar, Bhubaneswar',
  city: 'Bhubaneswar',
  distance: '2.7 km',
  distanceKm: 2.7,
  startingPrice: 349,
  priceRange: '₹₹',
  isOpen: false,
  closingTime: '6:00 PM',
  tags: ['Hair Colour', 'Highlights', 'Haircut'],
  services: ['Hair Colour', 'Haircut'],
  badge: '20% OFF',
  verified: true,
  businessType: 'Unisex Salon',
  availabilitySlots: [
  { time: 'Tomorrow 10 AM', available: true },
  { time: 'Tomorrow 2 PM', available: true }],

  genderServed: 'Unisex'
},
{
  id: 's6',
  name: 'Serenity Spa & Wellness',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_1dfe89c81-1772248659910.png",
  imageAlt: 'Tranquil spa with stone water features, bamboo accents, soft candlelight and earthy natural tones creating a peaceful retreat',
  rating: 4.9,
  reviewCount: 274,
  location: 'Nayapalli, Bhubaneswar',
  city: 'Bhubaneswar',
  distance: '4.2 km',
  distanceKm: 4.2,
  startingPrice: 799,
  priceRange: '₹₹₹',
  isOpen: true,
  closingTime: '9:00 PM',
  tags: ['Spa', 'Body Massage', 'Aromatherapy'],
  services: ['Spa'],
  badge: 'Top Rated',
  verified: true,
  businessType: 'Spa',
  availabilitySlots: [
  { time: '4:00 PM', available: true },
  { time: '5:30 PM', available: true },
  { time: '7:00 PM', available: true }],

  genderServed: 'Unisex'
},
{
  id: 's7',
  name: 'Bliss Nail Studio',
  image: "https://images.unsplash.com/photo-1661256059201-54ac28c7449e",
  imageAlt: 'Minimalist nail studio with pastel pink walls, white marble manicure tables and soft natural lighting',
  rating: 4.6,
  reviewCount: 143,
  location: 'Bapuji Nagar, Bhubaneswar',
  city: 'Bhubaneswar',
  distance: '1.8 km',
  distanceKm: 1.8,
  startingPrice: 299,
  priceRange: '₹',
  isOpen: true,
  closingTime: '8:00 PM',
  tags: ['Nail Extensions', 'Manicure', 'Pedicure'],
  services: ['Nails'],
  verified: true,
  businessType: 'Studio',
  availabilitySlots: [
  { time: '1:00 PM', available: true },
  { time: '3:30 PM', available: true },
  { time: '6:00 PM', available: true }],

  genderServed: 'Women'
},
{
  id: 's8',
  name: 'Lumière Bridal Studio',
  image: "https://img.rocket.new/generatedImages/rocket_gen_img_192033df5-1772256464751.png",
  imageAlt: 'Opulent bridal studio with crystal chandeliers, ivory drapes, vanity mirrors and a dedicated bridal preparation suite',
  rating: 5.0,
  reviewCount: 67,
  location: 'Khandagiri, Bhubaneswar',
  city: 'Bhubaneswar',
  distance: '5.1 km',
  distanceKm: 5.1,
  startingPrice: 2999,
  priceRange: '₹₹₹',
  isOpen: true,
  closingTime: '7:00 PM',
  tags: ['Bridal Makeup', 'Mehendi', 'Hair Styling'],
  services: ['Bridal', 'Makeup'],
  badge: 'Top Rated',
  verified: true,
  businessType: 'Studio',
  availabilitySlots: [
  { time: 'Sat 10 AM', available: true },
  { time: 'Sun 11 AM', available: true }],

  genderServed: 'Women'
}];


export const serviceCategories = [
{ id: 'all', label: 'All', icon: '✦' },
{ id: 'haircut', label: 'Haircut', icon: '✂️' },
{ id: 'hair-styling', label: 'Hair Styling', icon: '💇' },
{ id: 'beard', label: 'Beard', icon: '🪒' },
{ id: 'hair-colour', label: 'Hair Colour', icon: '🎨' },
{ id: 'facial', label: 'Facial', icon: '✨' },
{ id: 'nails', label: 'Nails', icon: '💅' },
{ id: 'spa', label: 'Spa', icon: '🌿' },
{ id: 'makeup', label: 'Makeup', icon: '💄' },
{ id: 'bridal', label: 'Bridal', icon: '👰' },
{ id: 'mens-grooming', label: "Men\'s Grooming", icon: '💈' }];


export const searchSuggestions = [
'Haircut',
"Men\'s Haircut",
'Hair Colour',
'Facial',
'Nail Extensions',
'Spa',
'Bridal Makeup',
'Beard Trim',
'Balayage',
'Hot Towel Shave'];


export const recentSearches = [
'Haircut near Patia',
'Facial Bhubaneswar',
'Beard trim'];