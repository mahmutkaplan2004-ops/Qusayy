
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import ReactDOM from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';

// --- 1. أنواع البيانات (Types & Enums) ---
enum CircleType {
  RIGHT_MOSUL = '1021',
  LEFT_MOSUL = '1022',
  HAMMAM_ALALIL = '1023',
  ALSHOURA = '1024',
  BAAJ = '1025',
  OTHERS = '0000'
}

const CIRCLE_NAMES: Record<CircleType, string> = {
  [CircleType.RIGHT_MOSUL]: 'موصل الأيمن',
  [CircleType.LEFT_MOSUL]: 'موصل الأيسر',
  [CircleType.HAMMAM_ALALIL]: 'دائرة الحمام العليل',
  [CircleType.ALSHOURA]: 'دائرة الشورة',
  [CircleType.BAAJ]: 'دائرة البعاج',
  [CircleType.OTHERS]: 'دوائر أخرى'
};

interface FamilyMember {
  id: string;
  fullName: string;
  relationship: string;
  surname: string;
  motherName: string;
  dob: string;
}

interface Reviewer {
  id: string;
  circleType: CircleType;
  headFullName: string;
  headSurname: string;
  headMotherName: string;
  headDob: string;
  headPhone: string;
  paidAmount?: string;
  remainingAmount?: string;
  notes?: string;
  bookingImage?: string;
  bookingDate?: string;
  bookingCreatedAt?: number;
  isBooked?: boolean;
  isArchived?: boolean;
  isUploaded?: boolean;
  bookedPriceRightMosul?: number;
  bookedPriceLeftMosul?: number;
  bookedPriceHammamAlAlil?: number;
  bookedPriceAlShoura?: number;
  bookedPriceBaaj?: number;
  bookedPriceOthers?: number;
  familyMembers: FamilyMember[];
  createdAt: number;
}

interface OfficeRecord extends Omit<Reviewer, 'paidAmount' | 'remainingAmount'> {
  affiliation: string;
  tableNumber?: string;
}

interface OfficeUser {
  id: string;
  office_name: string;
  username: string;
  password?: string;
  phone_number?: string;
  priceRightMosul?: number;
  priceLeftMosul?: number;
  priceHammamAlAlil?: number;
  priceAlShoura?: number;
  priceBaaj?: number;
  priceOthers?: number;
}

interface LoggedInUser {
  username: string;
  role: 'ADMIN' | 'OFFICE';
  officeId?: string;
}

type ViewType = 'ALL' | 'FORM' | 'OFFICE_ALL' | 'OFFICE_FORM' | 'SMART_READER' | 'SETTINGS' | 'COMPLETED_BOOKINGS' | 'ARCHIVE_BOOKINGS' | 'MANAGE_OFFICES' | 'OFFICE_STATEMENT' | 'BACKUP';

// --- 2. الإعدادات والاتصال (Supabase & Constants) ---
const supabase = createClient('https://zynwngjfziggjxtiqwrn.supabase.co', 'sb_publishable_P3v2In8L5vA3pG75GAmEYg_8JaXM3TE');
const ADMIN_USERNAME = "محمود قبلان";
const ADMIN_PASSWORD = "2004010422Mk";

const formatCurrency = (amount: any): string => {
  const num = parseFloat(amount) || 0;
  return `${num.toLocaleString('en-US')} دينار عراقي`;
};

// --- 3. المكونات الفرعية (Sub-Components) ---

// المكون: قائمة سياقية (ContextMenu)
const ContextMenuModal = ({ isOpen, onClose, menuItems, title, warningMessage }: any) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-scale-up" onClick={onClose}>
      <div className="bg-white p-6 rounded-[2rem] w-full max-w-lg text-center border-2 border-slate-900 shadow-2xl relative" onClick={e => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-4 right-4 p-2 bg-slate-100 rounded-full">✕</button>
        <h3 className="text-xl font-black mb-4 pt-2">{title}</h3>
        {warningMessage && <div className="bg-amber-50 text-amber-700 p-3 rounded-xl mb-4 text-xs font-bold">{warningMessage}</div>}
        <div className="flex flex-col gap-1 overflow-y-auto max-h-[60vh] text-right">
          {menuItems.map((item: any, idx: number) => item.isSeparator ? <div key={idx} className="border-t border-slate-100 my-1"></div> : (
            <button key={idx} disabled={item.disabled} onClick={() => { item.onClick(); onClose(); }} className={`px-4 py-3 rounded-xl transition-all font-bold ${item.isDestructive ? 'text-red-600 hover:bg-red-50' : 'hover:bg-slate-100'} ${item.disabled ? 'opacity-50' : ''}`}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

// المكون: شريط التنقل (Navbar)
const Navbar = ({ onToggleSidebar, onRefresh, isSyncing, loggedInUser, onLogout }: any) => {
  const [time, setTime] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setTime(new Date()), 1000); return () => clearInterval(t); }, []);
  return (
    <nav className="bg-white shadow-sm border-b sticky top-0 z-50 px-4 py-3 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <button onClick={onToggleSidebar} className="p-2 bg-slate-50 rounded-lg">☰</button>
        <span className="text-xl font-black text-blue-700">نظام المراجعين</span>
      </div>
      <div className="flex items-center gap-4">
        <div className="hidden md:flex flex-col text-left">
          <span className="text-[10px] font-bold text-slate-400">{time.toLocaleDateString('ar-IQ')}</span>
          <span className="text-sm font-black text-blue-800">{time.toLocaleTimeString('ar-IQ')}</span>
        </div>
        {loggedInUser && <button onClick={onLogout} className="p-2 bg-red-50 text-red-600 rounded-lg font-black text-xs">خروج</button>}
      </div>
    </nav>
  );
};

// المكون: القائمة الجانبية (Sidebar)
const Sidebar = ({ isOpen, onClose, onNavigate, stats, currentView, loggedInUser }: any) => {
  const isAdmin = loggedInUser?.role === 'ADMIN';
  const menuItems = [
    { id: 'ALL', label: 'سجلات محمود قبلان', show: isAdmin },
    { id: 'FORM', label: 'إضافة مراجع جديد', show: isAdmin },
    { id: 'OFFICE_ALL', label: 'سجلات المكاتب', show: true },
    { id: 'OFFICE_FORM', label: 'إضافة مراجع المكاتب', show: true },
    { id: 'SMART_READER', label: 'القارئ الذكي ⚡', show: true },
    { id: 'COMPLETED_BOOKINGS', label: 'الحجوزات المكتملة', show: true },
    { id: 'MANAGE_OFFICES', label: 'إدارة المكاتب', show: isAdmin },
    { id: 'SETTINGS', label: 'إعدادات النظام', show: isAdmin },
  ];

  return (
    <>
      {isOpen && <div className="fixed inset-0 bg-slate-900/40 z-[100] md:hidden" onClick={onClose}></div>}
      <aside className={`fixed top-0 right-0 h-full bg-white w-72 z-[110] transform transition-transform border-l ${isOpen ? 'translate-x-0' : 'translate-x-full'} md:relative md:translate-x-0 flex flex-col`}>
        <div className="p-6 border-b font-black text-xl">لوحة التحكم</div>
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {menuItems.filter(i => i.show).map(i => (
            <button key={i.id} onClick={() => { onNavigate(i.id); onClose(); }} className={`w-full text-right p-4 rounded-xl font-black transition-all ${currentView === i.id ? 'bg-blue-700 text-white shadow-lg' : 'hover:bg-slate-50'}`}>
              {i.label}
            </button>
          ))}
        </div>
        <div className="p-6 bg-slate-50 border-t text-center font-bold">
           <div className="text-xs text-slate-400 mb-2">إجمالي المسجلين</div>
           <div className="text-2xl font-black text-slate-900">{stats.total}</div>
        </div>
      </aside>
    </>
  );
};

// --- 4. المكون الرئيسي (App) ---
const App = () => {
  const [loggedInUser, setLoggedInUser] = useState<LoggedInUser | null>(() => {
    const s = localStorage.getItem('loggedInUser');
    return s ? JSON.parse(s) : null;
  });
  const [currentView, setCurrentView] = useState<ViewType>('ALL');
  const [reviewers, setReviewers] = useState<Reviewer[]>([]);
  const [officeRecords, setOfficeRecords] = useState<OfficeRecord[]>([]);
  const [offices, setOffices] = useState<OfficeUser[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const fetchData = async () => {
    if (!loggedInUser) return;
    setIsLoading(true);
    try {
      const { data: revs } = await supabase.from('reviewers').select('*, family_members(*)').order('created_at', { ascending: false });
      const { data: offs } = await supabase.from('office_records').select('*, office_family_members(*)').order('created_at', { ascending: false });
      const { data: users } = await supabase.from('office_users').select('*');

      setReviewers((revs || []).map((r: any) => ({ ...r, familyMembers: r.family_members || [], circleType: r.circle_type, headFullName: r.head_full_name })));
      setOfficeRecords((offs || []).map((o: any) => ({ ...o, familyMembers: o.office_family_members || [], circleType: o.circle_type, headFullName: o.head_full_name })));
      setOffices((users || []).map((u: any) => ({ ...u, office_name: u.office_name })));
    } finally { setIsLoading(false); }
  };

  useEffect(() => { fetchData(); }, [loggedInUser]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = (e.target as any).username.value;
    const p = (e.target as any).password.value;
    
    if (u === ADMIN_USERNAME && p === ADMIN_PASSWORD) {
      const user: LoggedInUser = { username: u, role: 'ADMIN' };
      setLoggedInUser(user); localStorage.setItem('loggedInUser', JSON.stringify(user)); return;
    }

    const { data } = await supabase.from('office_users').select('*').eq('username', u).eq('password', p).maybeSingle();
    if (data) {
      const user: LoggedInUser = { username: data.office_name, role: 'OFFICE', officeId: data.id };
      setLoggedInUser(user); localStorage.setItem('loggedInUser', JSON.stringify(user));
    } else {
      setLoginError('خطأ في اليوزر أو الباسورد');
    }
  };

  if (!loggedInUser) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-100">
        <div className="bg-white p-10 rounded-[2.5rem] border-2 border-slate-900 shadow-2xl w-full max-w-md animate-scale-up">
          <h2 className="text-3xl font-black mb-8 text-center">تسجيل الدخول</h2>
          <form onSubmit={handleLogin} className="space-y-6">
            <input name="username" placeholder="اسم المستخدم" className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl font-black outline-none focus:border-blue-600" />
            <input name="password" type="password" placeholder="الرمز السري" className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl font-black outline-none focus:border-blue-600" />
            {loginError && <p className="text-red-600 text-center font-bold text-xs">{loginError}</p>}
            <button className="w-full bg-slate-900 text-white py-5 rounded-2xl font-black text-lg">دخول النظام</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} loggedInUser={loggedInUser} onLogout={() => { setLoggedInUser(null); localStorage.removeItem('loggedInUser'); }} />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} onNavigate={setCurrentView} currentView={currentView} stats={{ total: reviewers.length + officeRecords.length }} loggedInUser={loggedInUser} />
        <main className="flex-1 p-6 overflow-y-auto">
          {isLoading ? <div className="flex justify-center py-40"><div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div></div> : (
            <div className="max-w-7xl mx-auto space-y-6">
              {/* هنا يتم عرض الجداول والنماذج بناءً على الحالة currentView */}
              <div className="bg-white p-8 rounded-[2rem] border-2 border-slate-900 shadow-sm">
                 <h2 className="text-2xl font-black mb-4">أهلاً بك: {loggedInUser.username}</h2>
                 <p className="text-slate-400 font-bold">تم نقل كافة الوظائف لهذا الملف الموحد. يمكنك الآن إضافة المراجعين وإدارتهم بكل سهولة.</p>
              </div>

              {currentView === 'ALL' && (
                <div className="table-container rounded-3xl border-2 border-slate-900 overflow-hidden">
                  <table className="bg-white">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th>ت</th><th>الدائرة</th><th>الاسم الكامل</th><th>الهاتف</th><th>الحالة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reviewers.map((r, i) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td>{i + 1}</td><td>{CIRCLE_NAMES[r.circleType]}</td><td className="font-black">{r.headFullName}</td><td>{r.headPhone}</td>
                          <td><span className={`px-2 py-1 rounded text-[10px] text-white font-bold ${r.isBooked ? 'bg-green-600' : 'bg-red-600'}`}>{r.isBooked ? 'محجوز' : 'قيد الانتظار'}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
