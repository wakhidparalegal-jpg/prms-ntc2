export type UserRole = "ADMIN" | "MANAGEMENT" | "GROUP LEADER" | "PUBLIC_GL";

export type ReportCategory =
  | "Progress Produksi"
  | "Safety/5S"
  | "Quality/Problem";

export type ReportStatus = "DONE" | "PENDING" | "OFF" | "LATE" | "PARTIAL";

export type ComplianceRating = "EXCELLENT" | "GOOD" | "WARNING" | "POOR";

export interface SessionUser {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  glId: string;
  isActive: boolean;
}

export interface Department {
  departmentId: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
}

export interface ProductionArea {
  areaId: string;
  departmentId: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface Shift {
  shiftId: string;
  shiftCode: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  deadlineTime: string;
  graceMinutes: number;
  isActive: boolean;
}

export interface GroupLeader {
  glId: string;
  employeeId: string;
  glCode: string;
  fullName: string;
  departmentId: string;
  areaId: string;
  shiftId: string;
  email: string;
  requiredDays: string;
  isActive: boolean;
  createdAt: string;
  targetPhotos?: number;
}

export interface UserAccount {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  glId: string;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string;
}

export interface ReportSchedule {
  scheduleId: string;
  scheduleType: "HOLIDAY" | "WORKDAY" | "CUSTOM";
  targetDate: string;
  glId: string;
  shiftId: string;
  isWorkingDay: boolean;
  customDeadline: string;
  notes: string;
}

export interface ReportImage {
  imageId: string;
  reportId: string;
  glId: string;
  driveFileId: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedAt: string;
}

export interface ProductionReport {
  reportId: string;
  glId: string;
  departmentId: string;
  areaId: string;
  shiftId: string;
  reportDate: string;
  category: ReportCategory;
  description: string;
  status: ReportStatus;
  photoCount: number;
  createdAt: string;
  uploadedAt: string;
  updatedBy: string;
}

export interface NotificationItem {
  notificationId: string;
  targetGlId: string;
  targetRole: string;
  title: string;
  message: string;
  type: "INFO" | "WARNING" | "ERROR" | "SUCCESS";
  isRead: boolean;
  relatedDate: string;
  createdAt: string;
}

export interface AuditLogItem {
  auditId: string;
  userId: string;
  userEmail: string;
  userRole: string;
  action: string;
  targetModule: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface MasterDataResponse {
  ok: boolean;
  departments: Department[];
  areas: ProductionArea[];
  shifts: Shift[];
  groupLeaders: GroupLeader[];
  schedules: ReportSchedule[];
  users: UserAccount[];
  today: string;
  serverTime: string;
}

export interface DashboardStatusRow {
  no: number;
  glId: string;
  glCode: string;
  employeeId: string;
  glName: string;
  departmentName: string;
  areaName: string;
  shiftId?: string;
  shiftName: string;
  shiftCode: string;
  targetPhotos?: number;
  reportDate: string;
  status: ReportStatus;
  indicator: "GREEN" | "YELLOW" | "RED" | "GRAY";
  photoCount: number;
  dailyAchievementPct?: number;
  monthlyUploadedDays?: number;
  monthlyRequiredDays?: number;
  monthlyCompliancePct?: number;
  monthlyPhotos?: number;
  monthlyTargetPhotos?: number;
  monthlyAchievementPct?: number;
  uploadTime: string;
  uploadedAt: string;
  reportId: string;
  reportIds: string[];
}

export interface DashboardShiftSummary {
  shiftId: string;
  shiftCode: string;
  shiftName: string;
  totalGL: number;
  requiredGL: number;
  uploadedGL: number;
  pendingGL: number;
  dailyCompliancePct: number;
  photosToday: number;
  targetPhotosToday: number;
  dailyAchievementPct: number;
  monthlyCompliancePct: number;
  monthlyPhotos: number;
  monthlyTargetPhotos: number;
  monthlyAchievementPct: number;
}

export interface MonthlyMatrixDay {
  d: string;
  num: number;
  day: string;
  hol: boolean;
  fut: boolean;
}

export interface MonthlyMatrixCell {
  s: "D" | "L" | "P" | "X" | "O" | "F";
  p?: number;
  t?: string;
  r?: string;
}

export interface MonthlyMatrixRow {
  glId: string;
  employeeId: string;
  glName: string;
  shiftId: string;
  shiftCode: string;
  shiftName: string;
  areaName: string;
  targetPhotos?: number;
  uploadedDays: number;
  requiredDays: number;
  missedDays: number;
  lateDays: number;
  compliancePct: number;
  totalPhotos?: number;
  monthlyTargetPhotos?: number;
  achievementPct?: number;
  cells: MonthlyMatrixCell[];
}

export interface MonthlyUploadMatrix {
  month: string;
  today: string;
  days: MonthlyMatrixDay[];
  dailyTotals: Array<{ u: number; q: number; m: number; l: number }>;
  rows: MonthlyMatrixRow[];
}

export interface DashboardData {
  ok: boolean;
  targetDate: string;
  serverTime: string;
  summary: {
    totalGroupLeaders: number;
    uploadedToday: number;
    pendingToday: number;
    lateOrPartialToday: number;
    photosToday: number;
    targetPhotosToday?: number;
    dailyPhotoAchievementPct?: number;
    dailyCompliancePct: number;
    monthlyAverageCompliancePct: number;
    monthlyAverageAchievementPct?: number;
  };
  shiftBreakdown?: DashboardShiftSummary[];
  charts: {
    dailyCompliance: Array<{
      date: string;
      label: string;
      compliancePct: number;
      uploadedGLs: number;
      requiredGLs: number;
      reportsCount: number;
      photosCount: number;
    }>;
    monthlyCompliance: Array<{
      month: string;
      label: string;
      compliancePct: number;
    }>;
    glComparison: Array<{
      glId?: string;
      employeeId?: string;
      glName: string;
      areaName: string;
      shiftId?: string;
      shiftCode?: string;
      shiftName?: string;
      targetPhotos?: number;
      compliancePct: number;
      uploadedDays: number;
      requiredDays: number;
      totalPhotos?: number;
      monthlyTargetPhotos?: number;
      achievementPct?: number;
    }>;
    uploadBreakdown: Array<{
      name: string;
      value: number;
      color: string;
    }>;
  };
  monthlyUploadMatrix?: MonthlyUploadMatrix;
  statusRows: DashboardStatusRow[];
  notifications: NotificationItem[];
}

export interface MonitoringRow {
  no: number;
  glId: string;
  glCode: string;
  employeeId: string;
  glName: string;
  departmentId: string;
  departmentName: string;
  areaId: string;
  areaName: string;
  shiftId: string;
  shiftCode: string;
  shiftName: string;
  targetPhotos?: number;
  reportDate: string;
  status: ReportStatus;
  photoCount: number;
  uploadedAt: string;
  categories: string[];
  reportIds: string[];
  reports: ProductionReport[];
  images: ReportImage[];
}

export interface MonitoringData {
  ok: boolean;
  date: string;
  month: string;
  rows: MonitoringRow[];
  calendarSummary: Record<
    string,
    {
      uploadedCount: number;
      totalGLs: number;
      photos: number;
      isHoliday: boolean;
    }
  >;
}

export interface ReportHistoryItem {
  reportId: string;
  glId: string;
  glName: string;
  employeeId: string;
  departmentName: string;
  areaName: string;
  shiftName: string;
  reportDate: string;
  category: ReportCategory;
  description: string;
  status: ReportStatus;
  photoCount: number;
  createdAt: string;
  uploadedAt: string;
  images: ReportImage[];
}

export interface ReportHistoryResponse {
  ok: boolean;
  items: ReportHistoryItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ComplianceRankingItem {
  rank: number;
  glId: string;
  employeeId: string;
  glName: string;
  departmentName: string;
  areaName: string;
  shiftCode?: string;
  shiftName: string;
  targetPhotos?: number;
  requiredDays: number;
  uploadedDays: number;
  lateDays: number;
  missedDays: number;
  compliancePct: number;
  totalPhotos?: number;
  targetTotalPhotos?: number;
  achievementPct?: number;
  rating: ComplianceRating;
}

export interface ComplianceAnalyticsData {
  ok: boolean;
  period: {
    startDate: string;
    endDate: string;
    month: string;
  };
  summary: {
    averageCompliance: number;
    averageAchievement?: number;
    totalPhotos?: number;
    totalTargetPhotos?: number;
    highest: ComplianceRankingItem | null;
    lowest: ComplianceRankingItem | null;
    highestAchievement?: ComplianceRankingItem | null;
    lowestAchievement?: ComplianceRankingItem | null;
    totalEvaluatedGLs: number;
  };
  rankings: ComplianceRankingItem[];
  dailyTrend: Array<{
    date: string;
    label: string;
    compliancePct: number;
    uploadedGLs: number;
    requiredGLs: number;
    reportsCount: number;
    photosCount: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    label: string;
    compliancePct: number;
  }>;
}

export type SettingsTab = "gl" | "holidays" | "org" | "audit";

export interface DownloadZipResponse {
  ok: boolean;
  delivery: "base64" | "drive_url";
  fileName: string;
  totalFiles: number;
  totalBytes: number;
  base64?: string;
  downloadUrl?: string;
}

export interface SyncDriveResponse {
  ok: boolean;
  removedImages: number;
  removedReports: number;
  updatedReports: number;
}
