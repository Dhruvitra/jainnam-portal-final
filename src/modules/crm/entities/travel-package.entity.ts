import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { dateColumnType, jsonColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

export type PackageCategory =
  | 'Domestic Packages'
  | 'International Packages'
  | 'Honeymoon Packages'
  | 'Family Packages'
  | 'Group Tours'
  | 'Adventure Packages'
  | 'Weekend Packages'
  | 'Custom Packages'
  | 'Corporate Travel';

@Entity('travel_packages')
@Index('IDX_travel_packages_packageCode', ['packageCode'], { unique: true })
@Index('IDX_travel_packages_destination', ['destination'])
@Index('IDX_travel_packages_category', ['category'])
@Index('IDX_travel_packages_isActive', ['isActive'])
export class TravelPackage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  packageCode!: string;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 150 })
  destination!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  country?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  state?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city?: string | null;

  @Column({ type: 'varchar', length: 80, default: 'Domestic Packages' })
  category!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 80 })
  duration!: string; // e.g., "5 Nights / 6 Days"

  @Column({ type: 'int', default: 1 })
  days!: number;

  @Column({ type: 'int', default: 0 })
  nights!: number;

  @Column({ type: 'float', default: 0 })
  startingPrice!: number;

  @Column({ type: 'float', default: 0 })
  pricePerPerson!: number;

  @Column({ type: 'float', default: 0 })
  childPrice!: number;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: jsonColumnType(), default: '[]' })
  availableDates!: string[];

  @Column({ type: 'varchar', length: 80, nullable: true })
  hotelCategory?: string | null;

  @Column({ type: 'text', nullable: true })
  accommodationDetails?: string | null;

  @Column({ type: 'text', nullable: true })
  transportationDetails?: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  meals?: string | null;

  @Column({ type: 'text', nullable: true })
  sightseeing?: string | null;

  @Column({ type: 'text', nullable: true })
  activities?: string | null;

  @Column({ type: jsonColumnType(), default: '[]' })
  inclusions!: string[];

  @Column({ type: jsonColumnType(), default: '[]' })
  exclusions!: string[];

  @Column({ type: jsonColumnType(), default: '[]' })
  durationOptions!: Array<{
    label: string;
    days: number;
    nights: number;
    startingPrice: number;
    pricePerPerson?: number;
    summary?: string;
  }>;

  @Column({ type: jsonColumnType(), default: '{}' })
  packageHighlights!: {
    transferIncluded?: boolean;
    stayIncluded?: boolean;
    mealIncluded?: boolean;
    sightseeingIncluded?: boolean;
    guideIncluded?: boolean;
    gstIncluded?: boolean;
    tcsIncluded?: boolean;
  };

  @Column({ type: jsonColumnType(), default: '[]' })
  itinerary!: Array<{
    day: number;
    title: string;
    description: string;
    meals?: string;
    transferVehicle?: string;
    transferFrom?: string;
    transferTo?: string;
    transferStops?: string[];
    activities?: string;
    stayAt?: string;
    checkInTime?: string;
    checkOutTime?: string;
    hotelCategory?: string;
    breakfastIncluded?: boolean;
    lunchIncluded?: boolean;
    dinnerIncluded?: boolean;
  }>;

  @Column({ type: 'text', nullable: true })
  termsAndConditions?: string | null;

  @Column({ type: jsonColumnType(), default: '[]' })
  images!: string[];

  @Column({ type: 'boolean', default: false })
  featured!: boolean;

  @Column({ type: 'varchar', length: 50, default: 'available' })
  availability!: string; // 'available' | 'limited' | 'sold_out'

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'int', default: 0 })
  viewCount!: number;

  @Column({ type: 'int', default: 0 })
  quoteCount!: number;

  @Column({ type: 'int', default: 0 })
  bookingCount!: number;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  deletedAt?: Date | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
