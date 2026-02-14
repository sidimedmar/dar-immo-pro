import React, { useState, useEffect, useCallback } from 'react';
import { 
  LayoutDashboard, Building2, Wrench, FileText, 
  Settings, LogOut, Menu, Sun, Moon, Eye, EyeOff, Search,
  Wallet, FolderOpen, Zap, RefreshCw, Database
} from 'lucide-react';
import Dashboard from './components/Dashboard';
import PropertiesView from './components/PropertiesView';
import Maintenance from './components/Maintenance';
import Financials from './components/Financials';
import Documents from './components/Documents';
import AdminPanel from './components/AdminPanel';
import UtilitiesView from './components/UtilitiesView';
import Login from './components/Login';

import { INITIAL_USERS, INITIAL_SETTINGS } from './constants';
import { Property, MaintenanceTicket, Expense, Document, ActivityLog, ActivityType, User, AppSettings, View, UtilityRecord, Payment } from './types';
import { getSupabaseClient } from './lib/supabase';

// Helper pour le LocalStorage (utilisé uniquement pour les paramètres locaux et auth temporaire)
const useLocalStorage = <T,>(key: string, initialValue: T) => {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.error(error);
      return initialValue;
    }
  });

  const setValue = (value: T | ((val: T) => T)) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      window.localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.error(error);
    }
  };
  return [storedValue, setValue] as const;
};

export default function App() {
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [darkMode, setDarkMode] = useLocalStorage('darimmo_dark', false);
  const [isDiscrete, setDiscrete] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  
  // Auth State
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Settings & Users (Restent en local pour la config initiale, mais users synchronisables)
  const [settings, setSettings] = useLocalStorage<AppSettings>('darimmo_settings', INITIAL_SETTINGS);
  const [localUsers, setLocalUsers] = useLocalStorage<User[]>('darimmo_users', INITIAL_USERS); // Fallback users

  // View State
  const [currentView, setCurrentView] = useState<View>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');

  // --- DATA STATE (From API) ---
  const [properties, setProperties] = useState<Property[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceTicket[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [utilityRecords, setUtilityRecords] = useState<UtilityRecord[]>([]);
  const [apiUsers, setApiUsers] = useState<User[]>([]);

  // Fix: Initialize Supabase client once using singleton
  const [supabase, setSupabase] = useState(() => getSupabaseClient());
  const isConnected = !!supabase;

  const refreshSupabase = useCallback(() => {
    // Force reset singleton with true
    setSupabase(getSupabaseClient(true));
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // --- API FETCHING ---
  const fetchData = useCallback(async () => {
    if (!supabase || !currentUser) return;
    setIsLoading(true);
    try {
      // 1. Properties & Payments
      const { data: propsData, error: propsError } = await supabase
        .from('properties')
        .select(`*, payments (*)`);
      
      if (propsError) throw propsError;

      // Transform to match TS types (ensure payments is array)
      const mappedProps: Property[] = (propsData || []).map((p: any) => ({
        ...p,
        payments: p.payments || []
      }));
      setProperties(mappedProps);

      // 2. Expenses
      const { data: expData } = await supabase.from('expenses').select('*').order('date', { ascending: false });
      setExpenses(expData || []);

      // 3. Maintenance
      const { data: maintData } = await supabase.from('maintenance_tickets').select('*').order('createdAt', { ascending: false });
      setMaintenance(maintData || []);

      // 4. Documents
      const { data: docData } = await supabase.from('documents').select('*').order('date', { ascending: false });
      setDocuments(docData || []);

      // 5. Utility Records
      const { data: utilData } = await supabase.from('utility_records').select('*');
      setUtilityRecords(utilData || []);

      // 6. Logs
      const { data: logData } = await supabase.from('activity_logs').select('*').order('date', { ascending: false }).limit(50);
      setLogs(logData || []);

      // 7. Users (if admin)
      if (currentUser.role === 'admin') {
         const { data: usersData } = await supabase.from('app_users').select('*');
         if (usersData && usersData.length > 0) {
             setApiUsers(usersData);
         }
      }

    } catch (err) {
      console.error("Erreur chargement données:", err);
    } finally {
      setIsLoading(false);
    }
  }, [supabase, currentUser]);

  // Load data on login
  useEffect(() => {
    if (currentUser && isConnected) {
      fetchData();
    } else if (currentUser && !isConnected) {
      // Mode hors ligne / Démo
      const localProps = JSON.parse(localStorage.getItem('darimmo_props') || '[]');
      if(localProps.length > 0) setProperties(localProps);
    }
  }, [currentUser, isConnected, fetchData]);


  // --- API ACTIONS ---

  const logActivity = async (type: ActivityType, description: string, propertyId?: string, amount?: number) => {
    if (!currentUser) return;
    const newLog: ActivityLog = {
      id: crypto.randomUUID(),
      type,
      description: `${currentUser.name}: ${description}`,
      date: new Date().toISOString(),
      propertyId,
      amount
    };
    
    // Optimistic Update
    setLogs(prev => [newLog, ...prev]);

    if (supabase) {
      await supabase.from('activity_logs').insert([newLog]);
    }
  };

  const handleAddProperty = async (property: Property) => {
    // Optimistic
    setProperties(prev => [property, ...prev]);
    
    if (supabase) {
      // Separate payments from property object for relational insert
      const { payments, ...propData } = property;
      await supabase.from('properties').insert([propData]);
    }
    logActivity('property', `Nouveau bien ajouté: ${property.number}`, property.id);
  };

  const handleUpdateProperty = async (updatedProperty: Property) => {
    setProperties(prev => prev.map(p => p.id === updatedProperty.id ? updatedProperty : p));
    
    if (supabase) {
      const { payments, ...propData } = updatedProperty;
      await supabase.from('properties').update(propData).eq('id', updatedProperty.id);
    }
    logActivity('property', `Mise à jour: ${updatedProperty.number}`, updatedProperty.id);
  };

  const handleDeleteProperty = async (id: string) => {
    setProperties(prev => prev.filter(p => p.id !== id));
    if (supabase) {
      await supabase.from('properties').delete().eq('id', id);
    }
    logActivity('property', 'Suppression bien');
  };

  const handleAddTicket = async (ticket: MaintenanceTicket) => {
    setMaintenance(prev => [ticket, ...prev]);
    if (supabase) {
      await supabase.from('maintenance_tickets').insert([ticket]);
    }
    logActivity('maintenance', `Nouveau ticket: ${ticket.title}`, ticket.propertyId);
  };

  const handleUpdateTicketStatus = async (id: string, status: MaintenanceTicket['status']) => {
    setMaintenance(prev => prev.map(t => {
      if (t.id === id) {
        const updatedLogs = [...(t.logs || []), { id: Date.now().toString(), date: new Date().toISOString(), status: status, note: `Statut changé: ${status} par ${currentUser?.name}` }];
        return { ...t, status, logs: updatedLogs };
      }
      return t;
    }));

    if (supabase) {
      // On récupère le ticket mis à jour depuis le state (compliqué sync), on fait un fetch simple ou on construit l'objet
      const ticket = maintenance.find(t => t.id === id);
      if (ticket) {
         const updatedLogs = [...(ticket.logs || []), { id: Date.now().toString(), date: new Date().toISOString(), status: status, note: `Statut changé: ${status} par ${currentUser?.name}` }];
         await supabase.from('maintenance_tickets').update({ status, logs: updatedLogs }).eq('id', id);
      }
    }
    logActivity('maintenance', 'Mise à jour statut ticket');
  };

  const handleAddExpense = async (expense: Expense) => {
    setExpenses(prev => [expense, ...prev]);
    if (supabase) {
      await supabase.from('expenses').insert([expense]);
    }
    logActivity('expense', `Dépense: ${expense.description}`, expense.propertyId, expense.amount);
  };

  const handleDeleteExpense = async (id: string) => {
    setExpenses(prev => prev.filter(e => e.id !== id));
    if (supabase) {
      await supabase.from('expenses').delete().eq('id', id);
    }
    logActivity('expense', 'Dépense supprimée');
  };

  const handleAddDocument = async (doc: Document) => {
    setDocuments(prev => [doc, ...prev]);
    if (supabase) {
      await supabase.from('documents').insert([doc]);
    }
    logActivity('document', `Document: ${doc.title}`, doc.propertyId);
  };

  const handleDeleteDocument = async (id: string) => {
    setDocuments(prev => prev.filter(d => d.id !== id));
    if (supabase) {
      await supabase.from('documents').delete().eq('id', id);
    }
    logActivity('document', 'Document supprimé');
  };

  const handleUpdateUtilityRecord = async (record: UtilityRecord) => {
    setUtilityRecords(prev => {
      const exists = prev.find(r => r.id === record.id);
      if (exists) {
        return prev.map(r => r.id === record.id ? record : r);
      }
      return [...prev, record];
    });

    if (supabase) {
      await supabase.from('utility_records').upsert(record);
    }
    logActivity('utility', `Facture ${record.type === 'somelec' ? 'Somelec' : 'SNDE'} mise à jour`, record.propertyId);
  };

  const handlePayment = async (id: string) => {
    const property = properties.find(p => p.id === id);
    if (!property) return;

    const newPayment: Payment = { 
      id: crypto.randomUUID(),
      // Dans la DB, propertyId est requis pour la table payments
      // @ts-ignore
      propertyId: id, 
      amount: property.rentAmount, 
      date: new Date().toISOString(), 
      month: new Date().toLocaleDateString('fr-FR', { month: 'long' }), 
      year: new Date().getFullYear() 
    };

    // Optimistic UI Update
    setProperties(prev => prev.map(p => {
      if (p.id === id) {
        return {
          ...p, status: 'paye',
          payments: [...p.payments, newPayment]
        };
      }
      return p;
    }));

    if (supabase) {
        // 1. Insert Payment
        await supabase.from('payments').insert([newPayment]);
        // 2. Update Property Status
        await supabase.from('properties').update({ status: 'paye' }).eq('id', id);
    }

    logActivity('payment', `Loyer payé ${property.number}`, property.id, property.rentAmount);
  };

  const handleUpdateUsers = async (newUsers: User[]) => {
      // Local fallback
      setLocalUsers(newUsers);
      setApiUsers(newUsers);
      
      if (supabase) {
          // Note: Full array replacement isn't efficient in SQL. 
          // We will just upsert all for now.
          await supabase.from('app_users').upsert(newUsers);
      }
  };

  const sendWhatsApp = (p: Property) => {
    if (!p.tenantPhone) return;
    const msg = `Bonjour ${p.tenantName}, rappel loyer ${p.number}. Montant: ${p.rentAmount} MRU.`;
    window.open(`https://wa.me/${p.tenantPhone.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  // Login Screen
  if (!currentUser) {
    // Merge local and api users for login check
    const allUsers = isConnected && apiUsers.length > 0 ? apiUsers : localUsers;
    return <Login users={allUsers} onLogin={setCurrentUser} appName={settings.appName} />;
  }

  // Filtering
  const filteredProperties = properties.filter(p => 
    p.number.toLowerCase().includes(searchQuery.toLowerCase()) || 
    p.tenantName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.address.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const NavItem = ({ view, icon: Icon, label }: { view: View, icon: any, label: string }) => {
    if (currentUser.role !== 'admin' && !currentUser.permissions.includes(view)) return null;
    return (
      <button
        onClick={() => { setCurrentView(view); setSidebarOpen(false); }}
        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors font-medium ${
          currentView === view 
            ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30' 
            : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
        }`}
      >
        <Icon className="w-5 h-5" />
        <span className="text-start">{label}</span>
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex font-sans transition-colors duration-200">
      
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-50 w-72 bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800 
        transform transition-transform duration-300 ease-in-out p-6 flex flex-col
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div className="flex items-center gap-3 mb-10 px-2">
          <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center shadow-lg text-white">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white leading-tight">{settings.appName}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
              V. 3.0 Cloud 
              {isConnected ? <span className="w-2 h-2 rounded-full bg-emerald-500" title="Connecté"></span> : <span className="w-2 h-2 rounded-full bg-slate-300" title="Local"></span>}
            </p>
          </div>
        </div>

        <nav className="space-y-2 flex-1">
          <NavItem view="dashboard" icon={LayoutDashboard} label="Tableau de bord" />
          <NavItem view="properties" icon={Building2} label="Mes Biens" />
          <NavItem view="financials" icon={Wallet} label="Finances" />
          <NavItem view="utilities" icon={Zap} label="Factures (Somelec/SNDE)" />
          <NavItem view="maintenance" icon={Wrench} label="Maintenance" />
          <NavItem view="documents" icon={FolderOpen} label="Documents" />
          
          {currentUser.role === 'admin' && (
            <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
              <NavItem view="admin" icon={Settings} label="Paramètres" />
            </div>
          )}
        </nav>

        <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-2">
           <div className="flex items-center gap-3 px-4 py-3 mb-2">
             <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-bold text-slate-600 dark:text-slate-300">
               {currentUser.name.charAt(0)}
             </div>
             <div className="overflow-hidden">
               <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{currentUser.name}</p>
               <p className="text-xs text-emerald-500 font-medium uppercase">{currentUser.role}</p>
             </div>
           </div>

           <div className="px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
              <button 
                onClick={() => setDiscrete(!isDiscrete)}
                className="w-full flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
              >
                {isDiscrete ? "Mode Discret" : "Mode Normal"}
                {isDiscrete ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              {isConnected && (
                <button 
                  onClick={fetchData}
                  disabled={isLoading}
                  className="w-full flex items-center justify-between text-xs text-slate-500 hover:text-emerald-500"
                >
                  Synchroniser
                  <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
                </button>
              )}
           </div>
           <button 
             onClick={() => setCurrentUser(null)}
             className="w-full flex items-center gap-3 px-4 py-3 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-xl transition-colors"
           >
            <LogOut className="w-5 h-5" />
            <span>Déconnexion</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        {/* Loading Overlay */}
        {isLoading && (
          <div className="absolute top-0 left-0 w-full h-1 bg-slate-100">
            <div className="h-full bg-emerald-500 animate-pulse w-1/3"></div>
          </div>
        )}

        {/* Header */}
        <header className="h-20 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-100 dark:border-slate-800 flex items-center justify-between px-6 lg:px-10 sticky top-0 z-30">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-slate-500 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-6 h-6" />
            </button>
            <h2 className="text-xl font-bold text-slate-800 dark:text-white hidden sm:block">
              {currentView === 'dashboard' && "Vue d'ensemble"}
              {currentView === 'properties' && "Vos Biens"}
              {currentView === 'maintenance' && "Centre de Maintenance"}
              {currentView === 'financials' && "Trésorerie & Dépenses"}
              {currentView === 'utilities' && "Suivi Charges (Somelec/SNDE)"}
              {currentView === 'documents' && "Espace Documents"}
              {currentView === 'admin' && "Panneau Administration"}
            </h2>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
             {/* Connection Status Indicator */}
             {!isConnected && (
               <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-amber-100 text-amber-700 rounded-full text-xs font-bold">
                 <Database className="w-3 h-3" /> Mode Local
               </div>
             )}

            <div className="relative hidden md:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Rechercher..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 pr-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-full text-sm outline-none focus:ring-2 ring-emerald-500/50 dark:text-white w-64 transition-all"
              />
            </div>
            
            <button 
              onClick={() => setDarkMode(!darkMode)}
              className="p-2.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-yellow-400 hover:scale-105 transition-transform"
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </header>

        {/* Scrollable Area */}
        <div className="flex-1 overflow-y-auto p-6 lg:p-10 scroll-smooth">
          <div className="max-w-7xl mx-auto">
            {currentView === 'dashboard' && (
              <Dashboard 
                properties={properties} 
                expenses={expenses} 
                maintenance={maintenance} 
                logs={logs}
                isDiscrete={isDiscrete}
              />
            )}

            {currentView === 'properties' && (
              <PropertiesView
                properties={filteredProperties}
                logs={logs}
                documents={documents}
                isDiscrete={isDiscrete}
                onAddProperty={handleAddProperty}
                onUpdateProperty={handleUpdateProperty}
                onDeleteProperty={handleDeleteProperty}
                onPayment={handlePayment}
                onReminder={sendWhatsApp}
              />
            )}

            {currentView === 'financials' && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Financials 
                  expenses={expenses}
                  properties={properties}
                  onAddExpense={handleAddExpense}
                  onDeleteExpense={handleDeleteExpense}
                />
              </div>
            )}

            {currentView === 'utilities' && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <UtilitiesView 
                  properties={filteredProperties}
                  utilityRecords={utilityRecords}
                  onUpdateRecord={handleUpdateUtilityRecord}
                />
              </div>
            )}

            {currentView === 'maintenance' && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Maintenance 
                  tickets={maintenance}
                  properties={properties}
                  onAddTicket={handleAddTicket}
                  onUpdateStatus={handleUpdateTicketStatus}
                />
              </div>
            )}

            {currentView === 'documents' && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Documents 
                  documents={documents}
                  properties={properties}
                  onAddDocument={handleAddDocument}
                  onDeleteDocument={handleDeleteDocument}
                />
              </div>
            )}

            {currentView === 'admin' && currentUser.role === 'admin' && (
              <AdminPanel 
                users={apiUsers.length > 0 ? apiUsers : localUsers}
                settings={settings}
                onUpdateSettings={setSettings}
                onUpdateUsers={handleUpdateUsers}
                onConfigUpdate={refreshSupabase}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}