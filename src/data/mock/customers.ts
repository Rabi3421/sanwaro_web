import type { Customer } from '@/types/partner';

/** Long-standing regulars, named explicitly so today's pinned bookings can reference them. */
const regularNames = [
  'Riya Sharma',
  'Ankit Panda',
  'Sonali Behera',
  'Subham Rout',
  'Pooja Jena',
  'Debasish Swain',
  'Ipsita Mohapatra',
  'Karan Agarwal',
  'Neha Tripathy',
  'Aditya Senapati',
  'Smita Dash',
  'Rahul Barik',
  'Tanya Kapoor',
  'Siddharth Nanda',
  'Lipsa Parida',
  'Vikram Singh',
  'Ritika Choudhury',
  'Abhishek Routray',
  'Swati Sahoo',
  'Manish Jain',
  'Anjali Pattnaik',
  'Sourav Biswal',
  'Kavya Reddy',
  'Arjun Hota',
  'Madhusmita Pani',
  'Nikhil Bhuyan',
  'Shreya Acharya',
  'Deepak Lenka',
  'Priyanka Mallick',
  'Rakesh Samal',
  'Sanjana Kar',
  'Omkar Sethi',
  'Barsha Majhi',
  'Yash Khandelwal',
  'Tapaswini Nayak',
  'Gaurav Mahapatra',
  'Isha Dey',
  'Akash Rout',
  'Suchitra Bal',
  'Rohan Mehta',
];

const firstNames = [
  'Aarti',
  'Abhinav',
  'Aishwarya',
  'Amrit',
  'Ankita',
  'Arpita',
  'Ayush',
  'Bhavna',
  'Chinmay',
  'Deepika',
  'Dibya',
  'Divya',
  'Gayatri',
  'Harish',
  'Jyoti',
  'Kiran',
  'Lopamudra',
  'Mitali',
  'Nandini',
  'Nirmal',
  'Pallavi',
  'Pranav',
  'Pritam',
  'Rashmi',
  'Rituparna',
  'Sagar',
  'Sambit',
  'Sasmita',
  'Shubhra',
  'Soumya',
  'Srikant',
  'Sunita',
  'Tushar',
  'Upasana',
  'Varun',
  'Zoya',
];

const lastNames = [
  'Mohanty',
  'Das',
  'Behera',
  'Sahu',
  'Panda',
  'Mishra',
  'Nayak',
  'Jena',
  'Swain',
  'Rath',
  'Parida',
  'Dash',
  'Pattnaik',
  'Samal',
  'Barik',
  'Sethi',
  'Biswal',
  'Lenka',
  'Mallick',
  'Bhoi',
  'Tripathy',
  'Acharya',
  'Kar',
  'Rout',
  'Senapati',
];

const OCCASIONAL_COUNT = 240;

/** Two people visiting for the very first time today. */
const newTodayNames = ['Ishita Samantaray', 'Kunal Bose'];

function createCustomer(name: string, index: number, customerSince: number): Customer {
  const [first, last] = name.toLowerCase().split(' ');
  return {
    id: `cu-${String(index + 1).padStart(3, '0')}`,
    name,
    phone: `+91 98765 ${String(51020 + index * 173).padStart(5, '0')}`,
    email: index % 5 < 3 ? `${first}.${last}@example.com` : undefined,
    customerSince,
  };
}

const regulars = regularNames.map((name, i) => createCustomer(name, i, -(420 + i * 9)));

const occasional = Array.from({ length: OCCASIONAL_COUNT }, (_, i) => {
  // Coprime steps give 240 distinct first/last name pairs.
  const name = `${firstNames[(i * 7) % firstNames.length]} ${lastNames[(i * 11) % lastNames.length]}`;
  // Roughly 30% became customers during the generated history window, the rest earlier.
  const customerSince = i % 10 < 3 ? -(1 + ((i * 37) % 82)) : -(90 + ((i * 53) % 600));
  return createCustomer(name, regularNames.length + i, customerSince);
});

const newToday = newTodayNames.map((name, i) =>
  createCustomer(name, regularNames.length + OCCASIONAL_COUNT + i, 0)
);

export const mockCustomers: Customer[] = [...regulars, ...occasional, ...newToday];

export const NEW_TODAY_CUSTOMER_IDS = newToday.map((customer) => customer.id) as [string, string];

/** Visit frequency for the booking generator: regulars come back more often. */
export function customerVisitWeight(index: number): number {
  return index < regularNames.length ? 2.5 : 1;
}
