
export type PropertyType = 'boutique' | 'maison' | 'appartement' | 'entrepot';
export type PropertyStatus = 'paye' | 'retard' | 'vide' | 'bientot_vide';
export type Period = 'mois' | 'trimestre' | 'semestre' | 'annee' | 'tout';
export type MaintenanceStatus = 'pending' | 'in_progress' | 'done';
export type ExpenseCategory = 'repair' | 'tax' | 'utility' | 'other';
export type DocumentType = 'contract' | 'receipt' | 'id_card' | 'other';
export type ActivityType = 'payment' | 'maintenance' | 'system' | 'expense' | 'document' | 'property' | 'utility';
export type UserRole = 'admin' | 'agent';
export type View = 'dashboard' | 'properties' | 'financials' | 'maintenance' | 'documents' | 'admin' | 'utilities';
export type UtilityType = 'somelec' | 'snde';
export type UtilityStatus = 'paid' | 'unpaid' | 'pending';

export interface User {
  id: string;
  username: string;
  password?: string; // Only used for editing, ideally hashed in real app
  role: UserRole;
  name: string;
  permissions: View[]; // List of allowed views
}

export interface AppSettings {
  appName: string;
  footerText: string;
  logoUrl?: string;
  primaryColor: string;
}

export interface Payment {
  id: string;
  amount: number;
  date: string;
  month: string;
  year: number;
  note?: string;
}

export interface Expense {
  id: string;
  propertyId: string;
  amount: number;
  category: ExpenseCategory;
  date: string;
  description: string;
}

export interface UtilityRecord {
  id: string;
  propertyId: string;
  type: UtilityType;
  monthStr: string; // Format "YYYY-MM"
  status: UtilityStatus;
  amount?: number;
  reading?: number; // Index compteur
  proofUrl?: string;
  updatedAt: string;
}

export interface MaintenanceLog {
  id: string;
  date: string;
  status: MaintenanceStatus;
  note: string;
}

export interface MaintenanceTicket {
  id: string;
  propertyId: string;
  title: string;
  description: string;
  status: MaintenanceStatus;
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
  cost?: number;
  logs: MaintenanceLog[];
}

export interface Document {
  id: string;
  propertyId: string;
  title: string;
  type: DocumentType;
  date: string;
  url?: string;
}

export interface ActivityLog {
  id: string;
  type: ActivityType;
  description: string;
  date: string;
  propertyId?: string;
  amount?: number;
}

export interface Property {
  id: string;
  type: PropertyType;
  number: string;
  address: string;
  rentAmount: number;
  tenantName?: string;
  tenantPhone?: string;
  entryDate?: string;
  contractEndDate?: string;
  nextPaymentDate?: string;
  status: PropertyStatus;
  payments: Payment[];
  notes?: string;
  deposit?: number;
  image?: string;
}

export interface AppState {
  properties: Property[];
  expenses: Expense[];
  maintenance: MaintenanceTicket[];
  documents: Document[];
  activityLogs: ActivityLog[];
}