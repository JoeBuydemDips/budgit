import {
  type LucideIcon,
  Wallet,
  PiggyBank,
  TrendingUp,
  ShieldCheck,
  Landmark,
  CreditCard,
  Banknote,
  Coins,
  ReceiptText,
  HandCoins,
  BadgePercent,
  ChartPie,
  Vault,
  Target,
  Calculator,
  CircleDollarSign,
  BriefcaseBusiness,
  Scale,
  House,
  Building2,
  Zap,
  Flame,
  Droplets,
  Wifi,
  Smartphone,
  Trash2,
  Sofa,
  BedDouble,
  Bath,
  WashingMachine,
  PaintRoller,
  Hammer,
  KeyRound,
  Sprout,
  Lamp,
  Package,
  Utensils,
  ShoppingCart,
  Coffee,
  Pizza,
  Sandwich,
  CookingPot,
  Cake,
  IceCreamCone,
  Apple,
  Salad,
  Beef,
  Fish,
  Croissant,
  GlassWater,
  Store,
  Car,
  Bike,
  Fuel,
  Plane,
  TrainFront,
  Bus,
  TramFront,
  CarTaxiFront,
  ParkingCircle,
  Wrench,
  Ship,
  Hotel,
  Luggage,
  Map as MapIcon,
  Tent,
  Mountain,
  Palmtree,
  Ticket,
  Compass,
  Stethoscope,
  Hospital,
  Pill,
  HeartPulse,
  Brain,
  Dumbbell,
  Activity,
  Footprints,
  Glasses,
  Smile,
  Accessibility,
  Bandage,
  Syringe,
  Flower2,
  BicepsFlexed,
  Volleyball,
  Medal,
  Heart,
  Church,
  Gift,
  Baby,
  PawPrint,
  Dog,
  Cat,
  UsersRound,
  HandHeart,
  HeartHandshake,
  GraduationCap,
  School,
  BookOpen,
  Pencil,
  Backpack,
  ToyBrick,
  PartyPopper,
  Gem,
  ShoppingBag,
  Shirt,
  Scissors,
  Sparkles,
  Watch,
  Globe,
  Tag,
  PackageOpen,
  Laptop,
  Headphones,
  Monitor,
  Printer,
  Camera,
  Armchair,
  Umbrella,
  Layers,
  Boxes,
  Repeat,
  Tv,
  Clapperboard,
  Music,
  Gamepad2,
  Popcorn,
  Palette,
  Guitar,
  BookMarked,
  Newspaper,
  Podcast,
  Cloud,
  Code,
  Radio,
  Puzzle,
  Trees,
  Tickets,
  CalendarDays,
  Mail,
  PhoneCall,
  GlobeLock,
  Shield,
  Clock,
  Truck,
  Briefcase,
  HardHat,
  FileText,
  HandHelping
} from 'lucide-react'
export interface IconOption {
  id: string
  Icon: LucideIcon
  label: string
  keywords: string[]
}
function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
function option(Icon: LucideIcon, id: string, aliases: string): IconOption {
  const label = id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([a-z])\d+$/, '$1')
  return { Icon, id, label, keywords: [normalize(label), ...aliases.split('|')] }
}
export const collections = [
  {
    title: 'Money & goals',
    icons: [
      option(Wallet, 'Wallet', 'income|wages|cash|allowance'),
      option(PiggyBank, 'PiggyBank', 'savings|saving|save'),
      option(TrendingUp, 'TrendingUp', 'investment|investments|investing|stocks|brokerage'),
      option(ShieldCheck, 'ShieldCheck', 'emergency fund|rainy day|insurance|protection'),
      option(Landmark, 'Landmark', 'bank|banking|mortgage'),
      option(CreditCard, 'CreditCard', 'debt|debts|credit|cards'),
      option(Banknote, 'Banknote', 'salary|paycheck|payroll'),
      option(Coins, 'Coins', 'change|coins'),
      option(ReceiptText, 'ReceiptText', 'bills|receipts|invoices'),
      option(HandCoins, 'HandCoins', 'loans|loan|repayment'),
      option(BadgePercent, 'BadgePercent', 'interest|rates|apr'),
      option(ChartPie, 'ChartPie', 'portfolio|allocation'),
      option(Vault, 'Vault', 'retirement|pension|ira|401k'),
      option(Target, 'Target', 'goals|goal'),
      option(Calculator, 'Calculator', 'taxes|tax|accounting'),
      option(CircleDollarSign, 'CircleDollarSign', 'money|dollars|funds'),
      option(BriefcaseBusiness, 'BriefcaseBusiness', 'work|business|career'),
      option(Scale, 'Scale', 'legal|lawyer|fees')
    ]
  },
  {
    title: 'Home & utilities',
    icons: [
      option(House, 'House', 'housing|home|rent|housing and utilities|housing utilities'),
      option(Building2, 'Building2', 'apartment|condo|property'),
      option(Zap, 'Zap', 'electricity|electric|power|energy|utilities'),
      option(Flame, 'Flame', 'heating|heat|natural gas|gas bill'),
      option(Droplets, 'Droplets', 'water|sewer'),
      option(Wifi, 'Wifi', 'internet|wifi|wi fi|broadband'),
      option(Smartphone, 'Smartphone', 'mobile|phone|cellular'),
      option(Trash2, 'Trash2', 'trash|waste|garbage'),
      option(Sofa, 'Sofa', 'furniture|living room'),
      option(BedDouble, 'BedDouble', 'bedroom|bed'),
      option(Bath, 'Bath', 'bathroom|bath'),
      option(WashingMachine, 'WashingMachine', 'laundry|appliances'),
      option(PaintRoller, 'PaintRoller', 'paint|renovation'),
      option(Hammer, 'Hammer', 'repairs|maintenance|handyman'),
      option(KeyRound, 'KeyRound', 'keys|security deposit'),
      option(Sprout, 'Sprout', 'garden|gardening|lawn'),
      option(Lamp, 'Lamp', 'lighting|decor'),
      option(Package, 'Package', 'moving|packages|shipping|delivery')
    ]
  },
  {
    title: 'Food & drink',
    icons: [
      option(Utensils, 'Utensils', 'food|meals|dining|restaurants'),
      option(ShoppingCart, 'ShoppingCart', 'groceries|grocery|supermarket'),
      option(Coffee, 'Coffee', 'cafe|coffee|starbucks'),
      option(Pizza, 'Pizza', 'pizza|takeout'),
      option(Sandwich, 'Sandwich', 'lunch|sandwich'),
      option(CookingPot, 'CookingPot', 'cooking|kitchen'),
      option(Cake, 'Cake', 'birthday|cakes'),
      option(IceCreamCone, 'IceCreamCone', 'dessert|treats'),
      option(Apple, 'Apple', 'fruit|produce'),
      option(Salad, 'Salad', 'vegetables|salad'),
      option(Beef, 'Beef', 'meat|butcher'),
      option(Fish, 'Fish', 'seafood|fish'),
      option(Croissant, 'Croissant', 'breakfast|bakery|bread'),
      option(GlassWater, 'GlassWater', 'drinks|beverages'),
      option(Store, 'Store', 'market|store')
    ]
  },
  {
    title: 'Travel & transport',
    icons: [
      option(Car, 'Car', 'transportation|transport|auto|car|vehicle'),
      option(Bike, 'Bike', 'cycling|bicycle|bike'),
      option(Fuel, 'Fuel', 'gas|fuel|gas station|petrol|gasoline'),
      option(Plane, 'Plane', 'vacation|vacations|flights|airfare|travel'),
      option(TrainFront, 'TrainFront', 'train|railway|transit'),
      option(Bus, 'Bus', 'bus|commute'),
      option(TramFront, 'TramFront', 'subway|metro|tram'),
      option(CarTaxiFront, 'CarTaxiFront', 'taxi|rideshare|uber|lyft'),
      option(ParkingCircle, 'ParkingCircle', 'parking'),
      option(Wrench, 'Wrench', 'mechanic|service|oil change|car repair'),
      option(Ship, 'Ship', 'cruise|ferry|boat'),
      option(Hotel, 'Hotel', 'hotel|lodging|accommodation'),
      option(Luggage, 'Luggage', 'luggage|baggage|holiday'),
      option(MapIcon, 'Map', 'roadtrip|maps'),
      option(Tent, 'Tent', 'camping|outdoors'),
      option(Mountain, 'Mountain', 'hiking|mountains'),
      option(Palmtree, 'Palmtree', 'beach|resort'),
      option(Ticket, 'Ticket', 'tickets|fare'),
      option(Compass, 'Compass', 'adventure')
    ]
  },
  {
    title: 'Health & fitness',
    icons: [
      option(Stethoscope, 'Stethoscope', 'medical|health|doctor|healthcare'),
      option(Hospital, 'Hospital', 'hospital|clinic'),
      option(Pill, 'Pill', 'pharmacy|prescriptions|medicine|medication'),
      option(HeartPulse, 'HeartPulse', 'wellness|checkup'),
      option(Brain, 'Brain', 'mental health|therapy|counseling'),
      option(Dumbbell, 'Dumbbell', 'gym|gym membership|fitness|workout'),
      option(Activity, 'Activity', 'exercise|running'),
      option(Footprints, 'Footprints', 'walking|shoes'),
      option(Glasses, 'Glasses', 'vision|optician|eyewear'),
      option(Smile, 'Smile', 'dental|dentist|teeth'),
      option(Accessibility, 'Accessibility', 'disability|accessibility'),
      option(Bandage, 'Bandage', 'first aid|bandages'),
      option(Syringe, 'Syringe', 'vaccines|shots'),
      option(Flower2, 'Flower2', 'spa|massage'),
      option(BicepsFlexed, 'BicepsFlexed', 'training|strength'),
      option(Volleyball, 'Volleyball', 'volleyball|sports'),
      option(Medal, 'Medal', 'athletics|competitions')
    ]
  },
  {
    title: 'Family & giving',
    icons: [
      option(Heart, 'Heart', 'giving|charity|donations|donation'),
      option(Church, 'Church', 'tithes|tithe|offerings|offering|tithes and offerings|church'),
      option(Gift, 'Gift', 'gifts|presents|christmas'),
      option(Baby, 'Baby', 'baby|baby expenses|diapers|infant'),
      option(PawPrint, 'PawPrint', 'pets|pet|pet care|vet|veterinary'),
      option(Dog, 'Dog', 'dog|puppy'),
      option(Cat, 'Cat', 'cat|kitten'),
      option(UsersRound, 'UsersRound', 'family|relatives|household'),
      option(HandHeart, 'HandHeart', 'support|benevolence'),
      option(HeartHandshake, 'HeartHandshake', 'community|volunteering|missions'),
      option(GraduationCap, 'GraduationCap', 'education|college|university|tuition'),
      option(School, 'School', 'school|daycare|childcare'),
      option(BookOpen, 'BookOpen', 'books|reading|library'),
      option(Pencil, 'Pencil', 'stationery|supplies'),
      option(Backpack, 'Backpack', 'student|backpack'),
      option(ToyBrick, 'ToyBrick', 'toys|children|kids'),
      option(PartyPopper, 'PartyPopper', 'celebrations|party|wedding'),
      option(Gem, 'Gem', 'engagement|jewelry')
    ]
  },
  {
    title: 'Shopping & personal',
    icons: [
      option(ShoppingBag, 'ShoppingBag', 'shopping|lifestyle|wants|personal'),
      option(Shirt, 'Shirt', 'clothes|clothing|fashion'),
      option(Scissors, 'Scissors', 'haircut|barber|salon|hair'),
      option(Sparkles, 'Sparkles', 'beauty|makeup|cosmetics'),
      option(Watch, 'Watch', 'watches|accessories'),
      option(Globe, 'Globe', 'international'),
      option(Tag, 'Tag', 'bargains|sale'),
      option(PackageOpen, 'PackageOpen', 'orders|amazon'),
      option(Laptop, 'Laptop', 'computer|laptop|electronics'),
      option(Headphones, 'Headphones', 'headphones|audio'),
      option(Monitor, 'Monitor', 'desktop|monitor'),
      option(Printer, 'Printer', 'printing|office'),
      option(Camera, 'Camera', 'photography|camera'),
      option(Armchair, 'Armchair', 'furnishing'),
      option(Umbrella, 'Umbrella', 'unexpected|contingency'),
      option(Layers, 'Layers', 'miscellaneous|misc|other'),
      option(Boxes, 'Boxes', 'storage')
    ]
  },
  {
    title: 'Leisure & subscriptions',
    icons: [
      option(Repeat, 'Repeat', 'subscriptions|subscription|recurring|memberships'),
      option(Tv, 'Tv', 'television|streaming|netflix'),
      option(Clapperboard, 'Clapperboard', 'movies|cinema|film'),
      option(Music, 'Music', 'music|spotify|concerts'),
      option(Gamepad2, 'Gamepad2', 'gaming|games|entertainment'),
      option(Popcorn, 'Popcorn', 'snacks|popcorn'),
      option(Palette, 'Palette', 'art|crafts|hobbies'),
      option(Guitar, 'Guitar', 'guitar|instruments'),
      option(BookMarked, 'BookMarked', 'courses|learning'),
      option(Newspaper, 'Newspaper', 'news|magazines'),
      option(Podcast, 'Podcast', 'podcasts'),
      option(Cloud, 'Cloud', 'cloud|hosting'),
      option(Code, 'Code', 'software|apps|coding'),
      option(Radio, 'Radio', 'radio'),
      option(Puzzle, 'Puzzle', 'puzzles|recreation'),
      option(Trees, 'Trees', 'parks|nature'),
      option(Tickets, 'Tickets', 'events|shows'),
      option(CalendarDays, 'CalendarDays', 'annual|monthly|calendar')
    ]
  },
  {
    title: 'Everyday services',
    icons: [
      option(Mail, 'Mail', 'mail|postage'),
      option(PhoneCall, 'PhoneCall', 'telephone|calls'),
      option(GlobeLock, 'GlobeLock', 'privacy|vpn'),
      option(Shield, 'Shield', 'security|warranty'),
      option(Clock, 'Clock', 'time|hourly'),
      option(Truck, 'Truck', 'freight|movers'),
      option(Briefcase, 'Briefcase', 'freelance|consulting'),
      option(HardHat, 'HardHat', 'construction|contractor'),
      option(FileText, 'FileText', 'documents|paperwork'),
      option(HandHelping, 'HandHelping', 'assistance|help')
    ]
  }
]
const all = collections.flatMap((section) => section.icons)
const byId = new Map(all.map((entry) => [entry.id, entry]))
export function lookupIcon(id?: string) {
  return id ? byId.get(id) : undefined
}

// Prefer whole phrases over individual words. "Gas bill" and "Gas station" need different icons.
export function suggestions(name: string) {
  const text = normalize(name)
  if (!text) return []
  return all
    .map((entry) => {
      let score = 0
      for (const keyword of entry.keywords) {
        if (text === keyword) score = 1000
        else if ((' ' + text + ' ').includes(' ' + keyword + ' '))
          score = Math.max(score, 100 + keyword.length)
        else if (text.length >= 3 && keyword.startsWith(text)) score = Math.max(score, 1)
      }
      return { entry, score }
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((hit) => hit.entry)
}
export function categoryIcon({ name, icon }: { name: string; icon?: string }) {
  return lookupIcon(icon) ?? suggestions(name)[0] ?? byId.get('Layers')!
}
export function searchIcons(query: string) {
  const text = normalize(query)
  return all.filter((entry) => entry.keywords.some((word) => word.includes(text)))
}

const recentKey = 'budgit.recentCategoryIcons'
export function recentIcons(): IconOption[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(recentKey) ?? '[]')
    return Array.isArray(ids) ? ids.slice(0, 8).flatMap((id) => lookupIcon(id) ?? []) : []
  } catch {
    return []
  }
}
export function rememberIcon(id?: string) {
  if (!id) return
  try {
    const previous = recentIcons()
      .map((option) => option.id)
      .filter((key) => key !== id)
    localStorage.setItem(recentKey, JSON.stringify([id, ...previous].slice(0, 8)))
  } catch {
    // Appearance is saved on the budget even if local history is unavailable.
  }
}
