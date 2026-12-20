
export type JobStatus = 'Draft' | 'Published' | 'Closed';
export type ApplicationStatus = 'Submitted' | 'Approved' | 'Rejected' | 'CandidateAccepted';
export type KycStatus = 'Pending' | 'Verified' | 'Rejected' | 'CorrectionRequired' | 'Not Started';
export type CandidateStatus = 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
export type TransactionStatus = 'Pending' | 'Approved' | 'Rejected' | 'Paid';

export interface Job {
  id: string;
  shortCode?: string;
  title: string;
  companyName: string;
  category: string;
  jobType: string;
  vacancies: number;
  location: string;
  qualification: string;
  experience: string;
  skills: string;
  description: string;
  responsibilities: string;
  salaryFixed?: number;
  salaryMin?: number;
  salaryMax?: number;
  salaryPeriod: string;
  earningsType: string;
  incentives?: string;
  commissionPercent?: number;
  perRegCommission?: number;
  perSaleCommission?: number;
  bonus?: string;
  workingHours: string;
  holidays: string;
  additionalBenefits?: string;
  bannerUrl?: string;
  posterUrl?: string;
  logoUrl?: string;
  photoUrls?: string[];
  introVideoUrl?: string;
  promoVideoUrl?: string;
  trainingFee: number;
  upiId?: string;
  status: JobStatus;
  createdAt: string;
}

export interface Application {
  id: string;
  jobId: string;
  candidateUid: string;
  status: ApplicationStatus;
  kycStatus: KycStatus;
  personalInfo: {
    fullName: string;
    fatherName: string;
    motherName: string;
    dob: string;
    gender: string;
    phone: string;
    email: string;
    address: string;
    hometown?: string;
    gps?: string;
    city: string;
    district: string;
    state: string;
    pincode: string;
  };
  education: {
    highestQual: string;
    school: string;
    passingYear: string;
    certificateUrl?: string;
  };
  experience: {
    isExperienced: boolean;
    prevCompany?: string;
    prevWork?: string;
    skills: string;
    languages: string;
    extraSkills?: string;
  };
  facilities: {
    hasSmartphone: boolean;
    mobileBrand?: string;
    mobileModel?: string;
    mobileRam?: string;
    hasLaptop: boolean;
    laptopBrand?: string;
    laptopModel?: string;
    laptopRam?: string;
    hasVehicle: boolean;
    vehicleType?: string;
    vehicleModel?: string;
    vehicleReg?: string;
    hasLicense: boolean;
    preferredLocation: string;
    workingHours: string;
  };
  kycDocs: {
    photoUrl?: string;
    aadharFrontUrl?: string;
    aadharBackUrl?: string;
    panUrl?: string;
    addressProofUrl?: string;
    schoolCert?: string;
    expCert?: string;
  };
  bankDetails?: {
    holder: string;
    name: string;
    acc: string;
    ifsc: string;
  };
  submittedAt: string;
  trainingPaid?: boolean;
  trainingCompleted?: boolean;
}

export interface CandidateProfile {
  uid: string;
  name?: string;
  email?: string;
  phone?: string;
  workerId?: string;
  candidateId: string;
  referralId?: string;
  status: CandidateStatus;
  kycStatus: KycStatus;
  walletBalance: number;
  totalEarnings: number;
  pendingCommission: number;
  approvedCommission: number;
  underVerificationCommission?: number;
  withdrawalProcessing?: number;
  totalWithdrawn: number;
  trainingProgress: number;
  completedModules?: string[];
  subscription?: {
    planId: string;
    planName: string;
    status: 'Active' | 'Expired';
    expiryDate: string;
    activatedAt: string;
  };
  dob?: string;
  gender?: string;
  education?: string;
  passingYear?: string;
  experience?: string;
  skills?: string;
  address?: string;
  hometown?: string;
  gps?: string;
  city?: string;
  state?: string;
  pincode?: string;
  summary?: string;
  linkedin?: string;
  portfolio?: string;
  selfieUrl?: string;
  aadharFrontUrl?: string;
  aadharBackUrl?: string;
  panUrl?: string;
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  createdAt: string;
  isDemo?: boolean;
}

export interface Activation {
  id: string;
  campaignId: string;
  campaignTitle: string;
  candidateUid: string;
  candidateId: string;
  vendorName: string;
  vendorPhone: string;
  status: 'Pending' | 'Verified' | 'Rejected';
  payoutAmount: number;
  submittedAt: string;
  verifiedVia?: string;
}

export interface VendorRecord {
  id: string;
  name: string;
  mobile: string;
  businessName: string;
  location: string;
  vendorId: string;
  registrationDate: string;
  referralId: string;
  referredByWorkerId: string;
  demoStatus: 'Pending' | 'Completed';
  registrationStatus: 'Not Registered' | 'Registered';
  verificationStatus: 'Verified' | 'Pending Verification' | 'Rejected' | 'Registered';
  commissionAmount: number;
  commissionStatus: 'Available' | 'Pending' | 'Rejected';
  isDemo?: boolean;
}

export interface TrainingModule {
  id: string;
  title: string;
  description: string;
  videoUrl: string;
  pdfUrl?: string;
  duration: string;
  sequence: number;
  isMandatory: boolean;
}

export interface TrainingCourse {
  id: string;
  title: string;
  description: string;
  modules: TrainingModule[];
  published: boolean;
}

export interface Transaction {
  id: string;
  candidateUid: string;
  workId?: string;
  referralId?: string;
  type: string;
  amount: number;
  status: TransactionStatus;
  createdAt: string;
}

export interface DemoTestResult {
  name: string;
  expected: string;
  actual: string;
  status: 'Pass' | 'Fail';
}
