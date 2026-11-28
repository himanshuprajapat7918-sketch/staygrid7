const SEED_IMAGES = {
  singleSunlit: './src/assets/images/room_single_sunlit_1795760870263.jpg',
  twinModern: './src/assets/images/room_twin_modern_1795760871002.jpg',
  studioBalcony: './src/assets/images/room_studio_balcony_1795760870263.jpg',
  cozyCorner: './src/assets/images/room_cozy_corner_1795760872624.jpg',
  commonLounge: './src/assets/images/hostel_common_lounge_1795760873361.jpg',
};

export interface SeedRoom {
  id: string;
  label: string;
  rent: number;
  status: 'available' | 'occupied';
  sharing?: string;
  roomType?: string;
  utilities: { electricity: boolean; water: boolean; gas: boolean };
  images: string[];
  maintenanceNotes: string;
  tenants?: Array<{
    id: string;
    name: string;
    phone: string;
    email?: string;
    rentStatus: 'paid' | 'pending';
    moveInDate?: string;
    bookingId?: string;
  }>;
}

export interface SeedFloor {
  id: string;
  name: string;
  rooms: SeedRoom[];
}

export interface SeedProperty {
  id: string;
  propertyType: 'hostel' | 'flat';
  name: string;
  location: string;
  formattedAddress?: string;
  coords?: { lat: number; lng: number } | null;
  gender?: string;
  amenities?: {
    food?: boolean;
    wifi?: boolean;
    laundry?: boolean;
    parking?: boolean;
    powerBackup?: boolean;
  };
  owner: {
    name: string;
    phone: string;
    email: string;
  };
  floors: SeedFloor[];
  updatedAt: string;
}

export const DEFAULT_SEED_PROPERTIES: SeedProperty[] = [
  {
    id: 'prop-horizon-koramangala',
    propertyType: 'hostel',
    name: 'Horizon Residency PG',
    location: 'Koramangala, Bengaluru',
    gender: 'Co-living',
    amenities: { food: true, wifi: true, laundry: true, parking: true, powerBackup: true },
    owner: {
      name: 'Rajeshwari Menon',
      phone: '+91 98450 32140',
      email: 'rajeshwari@horizonpg.in',
    },
    updatedAt: '2026-11-20T09:30:00.000Z',
    floors: [
      {
        id: 'fl-hor-0',
        name: 'Ground Floor',
        rooms: [
          {
            id: 'rm-hor-g01',
            label: 'G-01',
            rent: 11500,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.singleSunlit, SEED_IMAGES.commonLounge],
            maintenanceNotes:
              'Freshly painted last month. Dedicated 100 Mbps Wi-Fi router on floor, RO drinking water dispenser outside corridor, housekeeping three times a week.',
            tenants: [],
          },
          {
            id: 'rm-hor-g02',
            label: 'G-02',
            rent: 9200,
            status: 'occupied',
            sharing: 'Double',
            roomType: 'Non-AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.twinModern],
            maintenanceNotes:
              'Twin-sharing layout with individual lockable wardrobes and study lamps. Plumbing and geyser serviced in October.',
            tenants: [
              { id: 't-hor-g02-1', name: 'Rohan Verma', phone: '+91 98801 44120', rentStatus: 'pending' },
              { id: 't-hor-g02-2', name: 'Siddharth Rao', phone: '+91 98452 11904', rentStatus: 'paid' },
            ],
          },
          {
            id: 'rm-hor-g03',
            label: 'G-03',
            rent: 9200,
            status: 'available',
            sharing: 'Double',
            roomType: 'Non-AC',
            utilities: { electricity: true, water: true, gas: false },
            images: [SEED_IMAGES.cozyCorner, SEED_IMAGES.commonLounge],
            maintenanceNotes:
              'Quiet courtyard-facing corner room. Mosquito mesh installed on all windows; power backup covers lights, fan, and laptop sockets.',
            tenants: [],
          },
          {
            id: 'rm-hor-g04',
            label: 'G-04',
            rent: 10800,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              'Private single room near reception with biometric main entrance access and CCTV in common hallway.',
            tenants: [
              { id: 't-hor-g04-1', name: 'Ananya Nair', phone: '+91 97400 88219', rentStatus: 'paid' },
            ],
          },
        ],
      },
      {
        id: 'fl-hor-1',
        name: 'Floor 1',
        rooms: [
          {
            id: 'rm-hor-101',
            label: '101',
            rent: 14500,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.studioBalcony, SEED_IMAGES.commonLounge],
            maintenanceNotes:
              'East-facing balcony room with 1.5-ton inverter split AC (filter cleaned Nov 2026). Attached washroom with instant 25L water heater.',
            tenants: [],
          },
          {
            id: 'rm-hor-102',
            label: '102',
            rent: 12000,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              'Ergonomic study chair replaced recently. Laundry washing machine shared on terrace with weekly sanitization.',
            tenants: [
              { id: 't-hor-102-1', name: 'Kabir Mehta', phone: '+91 99002 67410', rentStatus: 'paid' },
            ],
          },
          {
            id: 'rm-hor-103',
            label: '103',
            rent: 9500,
            status: 'available',
            sharing: 'Double',
            roomType: 'Non-AC',
            utilities: { electricity: true, water: true, gas: true },
            images: [SEED_IMAGES.twinModern, SEED_IMAGES.cozyCorner],
            maintenanceNotes:
              'All-inclusive twin sharing room. Ceiling fan and LED battens newly upgraded; mattress protectors replaced every tenancy.',
            tenants: [],
          },
          {
            id: 'rm-hor-104',
            label: '104',
            rent: 12200,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: false },
            images: [SEED_IMAGES.cozyCorner],
            maintenanceNotes:
              'Well-ventilated single occupancy unit with blackout curtains and shoe rack at entrance.',
            tenants: [
              { id: 't-hor-104-1', name: 'Devika Iyer', phone: '+91 98455 21390', rentStatus: 'pending' },
            ],
          },
          {
            id: 'rm-hor-105',
            label: '105',
            rent: 14200,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.studioBalcony],
            maintenanceNotes:
              'Corner balcony room overlooking tree-lined street. Sub-meter installed outside door for transparent monthly electricity billing.',
            tenants: [],
          },
        ],
      },
      {
        id: 'fl-hor-2',
        name: 'Floor 2',
        rooms: [
          {
            id: 'rm-hor-201',
            label: '201',
            rent: 11800,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              'Top-floor sunlit room with acoustic window glazing and direct access to rooftop pantry.',
            tenants: [
              { id: 't-hor-201-1', name: 'Arjun Kulkarni', phone: '+91 98860 33120', rentStatus: 'paid' },
            ],
          },
          {
            id: 'rm-hor-202',
            label: '202',
            rent: 8800,
            status: 'available',
            sharing: 'Double',
            roomType: 'Non-AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.twinModern],
            maintenanceNotes:
              'Budget twin-sharing bed with two dedicated oak desks, pinboards, and high-speed dual-band Wi-Fi.',
            tenants: [],
          },
          {
            id: 'rm-hor-203',
            label: '203',
            rent: 13500,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: true, water: true, gas: true },
            images: [SEED_IMAGES.studioBalcony],
            maintenanceNotes:
              'Premium single suite with split AC, mini bookshelf, and weekly linen change included.',
            tenants: [
              { id: 't-hor-203-1', name: 'Pranav Joshi', phone: '+91 97411 55209', rentStatus: 'paid' },
            ],
          },
          {
            id: 'rm-hor-204',
            label: '204',
            rent: 11200,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.cozyCorner],
            maintenanceNotes:
              'Newly inspected bathroom fittings and fresh water-resistant paint. Zero seepage, quiet academic corridor.',
            tenants: [],
          },
        ],
      },
    ],
  },
  {
    id: 'prop-cedar-hinjewadi',
    propertyType: 'hostel',
    name: 'Cedar Grove Student Hostel',
    location: 'Hinjewadi, Pune',
    gender: 'Boys',
    amenities: { food: true, wifi: true, laundry: true, parking: true, powerBackup: true },
    owner: {
      name: 'Vikramaditya Deshmukh',
      phone: '+91 97641 88210',
      email: 'vikram@cedargrovehostel.in',
    },
    updatedAt: '2026-11-22T14:15:00.000Z',
    floors: [
      {
        id: 'fl-ced-0',
        name: 'Ground Floor',
        rooms: [
          {
            id: 'rm-ced-g01',
            label: 'G-01',
            rent: 7800,
            status: 'available',
            sharing: 'Double',
            roomType: 'Non-AC',
            utilities: { electricity: true, water: true, gas: true },
            images: [SEED_IMAGES.twinModern, SEED_IMAGES.commonLounge],
            maintenanceNotes:
              'Walking distance to Phase 1 IT shuttle stop. Solar water heating system operational 24/7; pest control conducted quarterly.',
            tenants: [],
          },
          {
            id: 'rm-ced-g02',
            label: 'G-02',
            rent: 7500,
            status: 'occupied',
            sharing: 'Double',
            roomType: 'Non-AC',
            utilities: { electricity: true, water: true, gas: false },
            images: [SEED_IMAGES.cozyCorner],
            maintenanceNotes:
              'Ground floor room with easy bicycle parking access and biometric attendance gate.',
            tenants: [
              { id: 't-ced-g02-1', name: 'Omkar Patil', phone: '+91 98230 19844', rentStatus: 'paid' },
            ],
          },
          {
            id: 'rm-ced-g03',
            label: 'G-03',
            rent: 9800,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              'Private room with oak study desk, full-length wardrobe, and 24-hour generator backup.',
            tenants: [],
          },
          {
            id: 'rm-ced-g04',
            label: 'G-04',
            rent: 7800,
            status: 'occupied',
            sharing: 'Triple',
            roomType: 'Non-AC',
            utilities: { electricity: true, water: true, gas: true },
            images: [SEED_IMAGES.twinModern],
            maintenanceNotes:
              'Clean vitrified tile flooring, newly serviced exhaust fan, and dedicated drinking water tap.',
            tenants: [
              { id: 't-ced-g04-1', name: 'Nikhil Sawant', phone: '+91 97652 77310', rentStatus: 'pending' },
            ],
          },
        ],
      },
      {
        id: 'fl-ced-1',
        name: 'Floor 1',
        rooms: [
          {
            id: 'rm-ced-101',
            label: '101',
            rent: 11500,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.studioBalcony, SEED_IMAGES.commonLounge],
            maintenanceNotes:
              'Spacious balcony room with split AC and fiber-optic LAN port at study desk. Deep-cleaned this week.',
            tenants: [],
          },
          {
            id: 'rm-ced-102',
            label: '102',
            rent: 8200,
            status: 'occupied',
            sharing: 'Double',
            roomType: 'Non-AC',
            utilities: { electricity: true, water: true, gas: true },
            images: [SEED_IMAGES.twinModern],
            maintenanceNotes:
              'Twin occupancy with separate steel storage lockers and common induction kitchenette on the landing.',
            tenants: [
              { id: 't-ced-102-1', name: 'Harshvardhan Shinde', phone: '+91 98501 44021', rentStatus: 'paid' },
            ],
          },
          {
            id: 'rm-ced-103',
            label: '103',
            rent: 10200,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: false },
            images: [SEED_IMAGES.cozyCorner],
            maintenanceNotes:
              'Cross-ventilated corner room with quiet garden outlook. Routine electrical safety audit passed in Nov 2026.',
            tenants: [],
          },
          {
            id: 'rm-ced-104',
            label: '104',
            rent: 11200,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              'Single occupancy suite with attached bathroom and weekly room sanitization.',
            tenants: [
              { id: 't-ced-104-1', name: 'Yash Bhosale', phone: '+91 98229 31088', rentStatus: 'paid' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'prop-maple-delhi',
    propertyType: 'hostel',
    name: 'Maple Court Scholars PG',
    location: 'North Campus, Delhi',
    gender: 'Girls',
    amenities: { food: true, wifi: true, laundry: true, parking: false, powerBackup: true },
    owner: {
      name: 'Ananya Malhotra',
      phone: '+91 98112 64590',
      email: 'ananya@maplecourtpg.in',
    },
    updatedAt: '2026-11-24T17:45:00.000Z',
    floors: [
      {
        id: 'fl-map-1',
        name: 'Floor 1',
        rooms: [
          {
            id: 'rm-map-101',
            label: '101',
            rent: 13800,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.studioBalcony, SEED_IMAGES.commonLounge],
            maintenanceNotes:
              '5 minutes from Vishwavidyalaya Metro. Split AC, study desk with bookshelf, and daily corridor housekeeping. Geyser serviced for winter.',
            tenants: [],
          },
          {
            id: 'rm-map-102',
            label: '102',
            rent: 9600,
            status: 'occupied',
            sharing: 'Double',
            roomType: 'Non-AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.twinModern],
            maintenanceNotes:
              'Twin-sharing academic room with two desks, bright daylight window, and RO water purifier on floor.',
            tenants: [
              { id: 't-map-102-1', name: 'Ishita Kapoor', phone: '+91 98104 99201', rentStatus: 'paid' },
            ],
          },
          {
            id: 'rm-map-103',
            label: '103',
            rent: 12400,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: true, water: true, gas: true },
            images: [SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              'All bills included up to 120 units/month. Wooden wardrobe, orthopedic single mattress, and 24/7 caretaker support.',
            tenants: [],
          },
          {
            id: 'rm-map-104',
            label: '104',
            rent: 9600,
            status: 'occupied',
            sharing: 'Double',
            roomType: 'Non-AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.cozyCorner],
            maintenanceNotes:
              'Quiet rear-facing room preferred by exam aspirants. Inverter backup connected to desk lamp and Wi-Fi.',
            tenants: [
              { id: 't-map-104-1', name: 'Riya Bansal', phone: '+91 98712 45601', rentStatus: 'paid' },
            ],
          },
          {
            id: 'rm-map-105',
            label: '105',
            rent: 11800,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: false },
            images: [SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              'Single occupancy with attached washroom and newly installed shower mixer.',
            tenants: [
              { id: 't-map-105-1', name: 'Megha Sethi', phone: '+91 98188 22014', rentStatus: 'pending' },
            ],
          },
        ],
      },
      {
        id: 'fl-map-2',
        name: 'Floor 2',
        rooms: [
          {
            id: 'rm-map-201',
            label: '201',
            rent: 12900,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.cozyCorner, SEED_IMAGES.commonLounge],
            maintenanceNotes:
              'Sunlit second-floor room with large window overlooking park. Fresh curtains and newly serviced ceiling fan.',
            tenants: [],
          },
          {
            id: 'rm-map-202',
            label: '202',
            rent: 9000,
            status: 'available',
            sharing: 'Double',
            roomType: 'Non-AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.twinModern],
            maintenanceNotes:
              'Affordable twin-sharing space with high-speed Wi-Fi, shared fridge on landing, and biometric entry.',
            tenants: [],
          },
          {
            id: 'rm-map-203',
            label: '203',
            rent: 13500,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.studioBalcony],
            maintenanceNotes:
              'Balcony studio room with AC and full-size desk. Roof waterproofing inspected before monsoon.',
            tenants: [
              { id: 't-map-203-1', name: 'Sanya Grover', phone: '+91 98119 60342', rentStatus: 'paid' },
            ],
          },
          {
            id: 'rm-map-204',
            label: '204',
            rent: 11500,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: true, water: true, gas: true },
            images: [SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              'Compact single room with all utilities covered and access to common study lounge.',
            tenants: [
              { id: 't-map-204-1', name: 'Tanya Khanna', phone: '+91 98991 33418', rentStatus: 'paid' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'prop-sharma-niwas-flats',
    propertyType: 'flat',
    name: 'Sharma Niwas — 2-Floor Family House Flats',
    location: 'Koramangala, Bengaluru',
    gender: 'Co-living',
    amenities: { food: false, wifi: true, laundry: false, parking: true, powerBackup: true },
    owner: {
      name: 'Suresh Sharma',
      phone: '+91 98451 77420',
      email: 'suresh.sharma@koramangalaflats.in',
    },
    updatedAt: '2026-11-25T10:10:00.000Z',
    floors: [
      {
        id: 'fl-sha-0',
        name: 'Ground Floor',
        rooms: [
          {
            id: 'rm-sha-gf1',
            label: 'GF-1BHK',
            rent: 16500,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: false },
            images: [SEED_IMAGES.studioBalcony, SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              'Independent ground-floor 1BHK flat in owner-occupied 2-floor residential house. Separate street gate, modular kitchen slab, covered two-wheeler parking, Cauvery water 24/7.',
            tenants: [],
          },
          {
            id: 'rm-sha-gf2',
            label: 'GF-Studio',
            rent: 13200,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'Non-AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.cozyCorner],
            maintenanceNotes:
              'Compact independent studio room with kitchenette and private bath. Repainted in October 2026.',
            tenants: [
              { id: 't-sha-gf2-1', name: 'Vikrant Nair', phone: '+91 98804 51209', rentStatus: 'paid' },
            ],
          },
        ],
      },
      {
        id: 'fl-sha-1',
        name: 'Floor 1',
        rooms: [
          {
            id: 'rm-sha-1f1',
            label: '1F-2BHK',
            rent: 22000,
            status: 'available',
            sharing: 'Double',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: false },
            images: [SEED_IMAGES.twinModern, SEED_IMAGES.studioBalcony],
            maintenanceNotes:
              'Spacious upper-floor 2BHK flat ideal for 2–3 college friends. Private front balcony, inverter backup, separate BESCOM electricity meter, and rooftop terrace access.',
            tenants: [],
          },
          {
            id: 'rm-sha-1f2',
            label: '1F-1BHK',
            rent: 15800,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              'Sunlit first-floor independent flat in quiet residential lane. Wooden wardrobes, geyser installed, zero brokerage directly from house owner.',
            tenants: [],
          },
        ],
      },
    ],
  },
  {
    id: 'prop-patil-villa-flats',
    propertyType: 'flat',
    name: 'Patil Villa — Independent House Flats',
    location: 'Hinjewadi, Pune',
    gender: 'Co-living',
    amenities: { food: false, wifi: true, laundry: false, parking: true, powerBackup: true },
    owner: {
      name: 'Meera Patil',
      phone: '+91 98220 51930',
      email: 'meera.patil@patilvilla.in',
    },
    updatedAt: '2026-11-25T11:20:00.000Z',
    floors: [
      {
        id: 'fl-pat-0',
        name: 'Ground Floor',
        rooms: [
          {
            id: 'rm-pat-gf1',
            label: 'GF-Flat A',
            rent: 12500,
            status: 'available',
            sharing: 'Single',
            roomType: 'Non-AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.cozyCorner, SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              'Independent 1BHK portion in a clean 2-floor citizen house near Phase 1. Private entry, piped gas line connected, and courtyard scooter parking.',
            tenants: [],
          },
          {
            id: 'rm-pat-gf2',
            label: 'GF-Flat B',
            rent: 11000,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'Non-AC',
            utilities: { electricity: false, water: true, gas: false },
            images: [SEED_IMAGES.singleSunlit],
            maintenanceNotes:
              '1RK semi-furnished flat with ceiling fan, wardrobe, and solar hot water supply.',
            tenants: [
              { id: 't-pat-gf2-1', name: 'Saurabh Joshi', phone: '+91 98233 77812', rentStatus: 'paid' },
            ],
          },
        ],
      },
      {
        id: 'fl-pat-1',
        name: 'Floor 1',
        rooms: [
          {
            id: 'rm-pat-1f1',
            label: '1F-Flat A',
            rent: 18500,
            status: 'available',
            sharing: 'Double',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.studioBalcony, SEED_IMAGES.twinModern],
            maintenanceNotes:
              'Bright first-floor 2BHK residential flat suitable for students or interns. Balcony overlooks garden, newly serviced plumbing, and fiber broadband ready.',
            tenants: [],
          },
          {
            id: 'rm-pat-1f2',
            label: '1F-Flat B',
            rent: 13000,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: false },
            images: [SEED_IMAGES.twinModern],
            maintenanceNotes:
              'Independent upper-floor 1BHK with attached dry balcony for washing machine.',
            tenants: [
              { id: 't-pat-1f2-1', name: 'Aishwarya Kulkarni', phone: '+91 97654 22190', rentStatus: 'paid' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'prop-verma-residence-flats',
    propertyType: 'flat',
    name: 'Verma Residence — 2-Floor House Flats',
    location: 'North Campus, Delhi',
    gender: 'Co-living',
    amenities: { food: false, wifi: true, laundry: false, parking: true, powerBackup: true },
    owner: {
      name: 'Harish Verma',
      phone: '+91 98104 33812',
      email: 'harish.verma@northcampusflats.in',
    },
    updatedAt: '2026-11-26T08:40:00.000Z',
    floors: [
      {
        id: 'fl-ver-0',
        name: 'Ground Floor',
        rooms: [
          {
            id: 'rm-ver-gf1',
            label: 'GF-1BHK',
            rent: 15000,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: false },
            images: [SEED_IMAGES.singleSunlit, SEED_IMAGES.cozyCorner],
            maintenanceNotes:
              'Ground-floor independent flat in local family 2-floor home, 6 mins walk from DU North Campus. Separate entrance, IGL gas connection available, quiet neighborhood.',
            tenants: [],
          },
          {
            id: 'rm-ver-gf2',
            label: 'GF-1RK',
            rent: 11800,
            status: 'occupied',
            sharing: 'Single',
            roomType: 'Non-AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.cozyCorner],
            maintenanceNotes:
              'Independent single-room flat with pantry counter and attached washroom.',
            tenants: [
              { id: 't-ver-gf2-1', name: 'Aditya Saxena', phone: '+91 98111 45209', rentStatus: 'paid' },
            ],
          },
        ],
      },
      {
        id: 'fl-ver-1',
        name: 'Floor 1',
        rooms: [
          {
            id: 'rm-ver-1f1',
            label: '1F-2BHK',
            rent: 21500,
            status: 'available',
            sharing: 'Double',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: false },
            images: [SEED_IMAGES.studioBalcony, SEED_IMAGES.twinModern],
            maintenanceNotes:
              'First-floor independent 2BHK flat with split AC in both rooms, study desks, RO kitchen purifier, and full roof access.',
            tenants: [],
          },
          {
            id: 'rm-ver-1f2',
            label: '1F-1BHK',
            rent: 15500,
            status: 'available',
            sharing: 'Single',
            roomType: 'AC',
            utilities: { electricity: false, water: true, gas: true },
            images: [SEED_IMAGES.twinModern],
            maintenanceNotes:
              'Well-lit upper-floor flat in 2-storey house. Separate sub-meter, geyser serviced for winter, and CCTV at main street gate.',
            tenants: [],
          },
        ],
      },
    ],
  },
];

export const DEFAULT_SEED_COMPLAINTS = [
  {
    id: 'cmp-seed-1',
    propertyId: 'prop-horizon-koramangala',
    propertyName: 'Horizon Residency PG',
    roomId: 'rm-hor-g02',
    roomLabel: 'G-02',
    tenantName: 'Rohan Verma',
    tenantPhone: '+91 98801 44120',
    tenantEmail: 'rohan.verma@campus.edu',
    category: 'Plumbing / Water',
    urgency: 'High',
    subject: 'Bathroom geyser not heating & tap leak in Room G-02',
    letterBody:
      'Dear Property Owner,\n\nI am writing to report that the hot water geyser in Room G-02 has stopped heating since yesterday evening, and the washbasin tap is dripping continuously. Kindly arrange a plumber/technician inspection at the earliest.\n\nThank you,\nRohan Verma (Room G-02)',
    status: 'Pending',
    createdAt: '2026-11-26T09:15:00.000Z',
    landlordReply: '',
    aiTriage: {
      priority: 'High',
      alertHeadline: 'Hot water geyser failure & tap leak reported in Room G-02 (Horizon Residency PG).',
      recommendedAction:
        'Dispatch plumber/electrician today to inspect geyser heating element and replace tap washer.',
      suggestedSla: 'Within 12 hours',
    },
  },
];

export const DEFAULT_SEED_NOTIFICATIONS = [
  {
    id: 'notif-seed-1',
    type: 'complaint',
    complaintId: 'cmp-seed-1',
    propertyId: 'prop-horizon-koramangala',
    propertyName: 'Horizon Residency PG',
    roomLabel: 'G-02',
    title: 'New High-Urgency Maintenance Complaint — Room G-02',
    message: 'Rohan Verma filed a complaint letter: "Bathroom geyser not heating & tap leak in Room G-02".',
    aiHeadline: 'Hot water geyser failure & tap leak reported in Room G-02 (Horizon Residency PG).',
    aiAction: 'Dispatch plumber/electrician today to inspect geyser heating element and replace tap washer.',
    read: false,
    createdAt: '2026-11-26T09:15:05.000Z',
  },
];

export const DEFAULT_SEED_REVIEWS = [
  {
    id: 'rev-seed-1',
    propertyId: 'prop-horizon-koramangala',
    roomId: 'rm-hor-g01',
    roomLabel: 'G-01',
    reviewerName: 'Neha Deshpande',
    stayType: 'Former Tenant',
    rating: 5,
    comment:
      'Bright sunlit corner window, reliable 100 Mbps Wi-Fi for late-night coding, and prompt housekeeping three times a week.',
    createdAt: '2026-11-12T10:00:00.000Z',
  },
  {
    id: 'rev-seed-2',
    propertyId: 'prop-horizon-koramangala',
    roomId: 'rm-hor-g02',
    roomLabel: 'G-02',
    reviewerName: 'Rohan Verma',
    stayType: 'Current Tenant',
    rating: 4,
    comment:
      'Spacious twin-sharing room with sturdy study desks and lockable cupboards. Great location near Koramangala bus stops.',
    createdAt: '2026-11-18T14:30:00.000Z',
  },
  {
    id: 'rev-seed-3',
    propertyId: 'prop-sharma-niwas-flats',
    roomId: 'rm-sha-gf1',
    roomLabel: 'GF-1BHK',
    reviewerName: 'Karan Mehta',
    stayType: 'Visited Room',
    rating: 5,
    comment:
      'Very peaceful 2-floor residential family house with private entrance, clean kitchen counter, and helpful owners.',
    createdAt: '2026-11-21T11:20:00.000Z',
  },
];

export const DEFAULT_SEED_NOTICES = [
  {
    id: 'not-seed-1',
    propertyId: 'prop-horizon-koramangala',
    propertyName: 'Horizon Residency PG',
    title: 'Monthly Rent Reminder — Due by 5th of Month',
    category: 'Rent Reminder',
    priority: 'Important',
    message:
      'Dear Residents, kindly clear your monthly room rent and electricity meter bills on or before the 5th via UPI or bank transfer. Contact the warden office for receipts.',
    postedBy: 'Rajeshwari Menon',
    createdAt: '2026-11-24T08:00:00.000Z',
  },
  {
    id: 'not-seed-2',
    propertyId: 'all',
    propertyName: 'All StayGrid Properties',
    title: 'Overhead Water Tank Cleaning & Filter Maintenance',
    category: 'Water / Power Schedule',
    priority: 'Urgent',
    message:
      'Scheduled overhead tank cleaning and RO water filter servicing will take place this Sunday between 10:00 AM and 12:30 PM. Please store drinking and utility water in advance.',
    postedBy: 'StayGrid Property Management',
    createdAt: '2026-11-25T16:45:00.000Z',
  },
];
