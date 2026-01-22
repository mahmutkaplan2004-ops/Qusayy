
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { CircleType, ViewType, Reviewer, OfficeRecord, CIRCLE_NAMES, LoggedInUser, UserRole, OfficeUser, BookingSource, ViewHistoryEntry, OfficeSettlement } from './types.ts';
import ReviewerForm from './components/ReviewerForm.tsx';
import OfficeForm from './components/OfficeForm.tsx';
import SmartReader from './components/SmartReader.tsx';
import Sidebar from './components/Sidebar.tsx';
import Navbar from './components/Navbar.tsx';
import BackupManager from './components/BackupManager.tsx';
import ReviewerTable from './components/ReviewerTable.tsx';
import OfficeTable from './components/OfficeTable.tsx';
import LoginScreen from './components/LoginScreen.tsx';
import ManageOffices from './components/ManageOffices.tsx';
import BookingAlbum from './components/BookingAlbum.tsx';
import ArchiveBookings from './components/ArchiveBookings.tsx';
import CompletedBookings from './components/CompletedBookings.tsx';
import SettingsPage from './components/SettingsPage.tsx';
import OfficeStatement from './components/OfficeStatement.tsx';
import SettleOfficePage from './components/SettleOfficePage.tsx';
import { supabase, isSupabaseConfigured } from './lib/supabase.ts';
import { formatCurrency } from './lib/formatCurrency.ts';
import { GoogleGenAI } from '@google/genai';

const ADMIN_USERNAME = "محمود قبلان";
const ADMIN_PASSWORD = "2004010422Mk";

const App: React.FC = () => {
  const [loggedInUser, setLoggedInUser] = useState<LoggedInUser | null>(() => {
    try {
      const storedUser = localStorage.getItem('loggedInUser');
      return storedUser ? JSON.parse(storedUser) : null;
    } catch (error) { return null; }
  });

  const isAdmin = loggedInUser?.role === 'ADMIN';
  
  const [loginError, setLoginError] = useState<string | null>(null);
  const [currentView, setCurrentView] = useState<ViewType>('ALL');
  const [currentViewData, setCurrentViewData] = useState<any>(null);
  const [viewHistory, setViewHistory] = useState<ViewHistoryEntry[]>([]);
  const [reviewers, setReviewers] = useState<Reviewer[]>([]);
  const [officeRecords, setOfficeRecords] = useState<OfficeRecord[]>([]);
  const [allOfficeUsers, setAllOfficeUsers] = useState<OfficeUser[]>([]);
  const [officeSettlements, setOfficeSettlements] = useState<OfficeSettlement[]>([]);
  const [bookingSources, setBookingSources] = useState<BookingSource[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [editingReviewer, setEditingReviewer] = useState<Reviewer | null>(null);
  const [editingOffice, setEditingOffice] = useState<OfficeRecord | null>(null);
  const [selectedOfficeForAction, setSelectedOfficeForAction] = useState<OfficeUser | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<{message: string, type: 'success' | 'error'} | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000); 
  };

  useEffect(() => {
    if (loggedInUser && loggedInUser.role === 'OFFICE') {
      const checkLogoutStatus = async () => {
        const { data } = await supabase.from('office_users').select('force_logout').eq('office_name', loggedInUser.username).single();
        if (data?.force_logout) {
          await supabase.from('office_users').update({ force_logout: false }).eq('office_name', loggedInUser.username);
          handleLogout();
          alert('انتهت جلستك. تم تسجيل خروجك من قبل المسؤول.');
        }
      };
      const interval = setInterval(checkLogoutStatus, 15000);
      return () => clearInterval(interval);
    }
  }, [loggedInUser]);

  const stats = useMemo(() => {
    let filteredReviewers = reviewers;
    let filteredOfficeRecords = officeRecords;
    if (loggedInUser?.role === 'OFFICE') {
      filteredReviewers = []; 
      filteredOfficeRecords = officeRecords.filter(o => o.affiliation === loggedInUser.username);
    }
    const total = filteredReviewers.length + filteredOfficeRecords.length;
    const booked = filteredReviewers.filter(r => r.isBooked).length + filteredOfficeRecords.filter(o => o.isBooked).length;
    const uploaded = filteredReviewers.filter(r => r.isUploaded).length + filteredOfficeRecords.filter(o => o.isUploaded).length;
    return { total, booked, notBooked: total - booked, uploaded, notUploaded: total - uploaded };
  }, [reviewers, officeRecords, loggedInUser]);

  const activeReviewers = useMemo(() => reviewers.filter(r => !r.isArchived), [reviewers]);
  const activeOfficeRecords = useMemo(() => officeRecords.filter(o => !o.isArchived), [officeRecords]);

  const handleLogin = async (usernameInput: string, passwordInput: string) => {
    setLoginError(null); setIsLoading(true);
    if (usernameInput === ADMIN_USERNAME && passwordInput === ADMIN_PASSWORD) {
      const user: LoggedInUser = { username: ADMIN_USERNAME, role: 'ADMIN' };
      setLoggedInUser(user); localStorage.setItem('loggedInUser', JSON.stringify(user));
      showToast('تم تسجيل الدخول كمدير'); setIsLoading(false); setCurrentView('ALL'); return;
    }
    if (isSupabaseConfigured) {
      try {
        // السماح بالدخول باستخدام اسم المكتب أو اليوزر
        const { data, error } = await supabase
          .from('office_users')
          .select('*')
          .or(`office_name.eq."${usernameInput}",username.eq."${usernameInput}"`)
          .eq('password', passwordInput)
          .maybeSingle();

        if (error) throw error;
        if (data) {
          const user: LoggedInUser = { username: data.office_name, role: 'OFFICE', officeId: data.id };
          setLoggedInUser(user); localStorage.setItem('loggedInUser', JSON.stringify(user));
          showToast(`مرحباً بك: ${data.office_name}`); setIsLoading(false); setCurrentView('OFFICE_FORM'); return;
        } else {
          setLoginError("اسم المستخدم أو كلمة المرور غير صحيحة");
        }
      } catch (error: any) {
        setLoginError(`فشل تسجيل الدخول: ${error.message}`);
      }
    }
    setIsLoading(false);
  };

  const handleLogout = () => { setLoggedInUser(null); localStorage.removeItem('loggedInUser'); setCurrentView('ALL'); setViewHistory([]); };

  const fetchAllData = async (silent = false) => {
    if (!loggedInUser || !isSupabaseConfigured) return;
    if (!silent) setIsLoading(true); else setIsSyncing(true);
    try {
      const results = await Promise.allSettled([
        supabase.from('reviewers').select('*, family_members(*)').order('created_at', { ascending: true }),
        supabase.from('office_users').select('*').order('office_name', { ascending: true }),
        supabase.from('office_records').select('*, office_family_members(*)').order('created_at', { ascending: true }),
        supabase.from('office_settlements').select('*').order('transaction_date', { ascending: false })
      ]);

      const [revResult, officeUsersResult, offResult, settlementsResult] = results.map(r => r.status === 'fulfilled' ? r.value : { data: [], error: r.reason });

      setReviewers((revResult.data || []).map((rev: any) => ({
        id: rev.id, circleType: rev.circle_type, headFullName: rev.head_full_name, headSurname: rev.head_surname,
        headMotherName: rev.head_mother_name, headDob: rev.head_dob, headPhone: rev.head_phone,
        paidAmount: rev.paid_amount, remainingAmount: rev.remaining_amount, notes: rev.notes,
        bookingImage: rev.booking_image, bookingDate: rev.booking_date, 
        bookingCreatedAt: rev.booking_created_at ? new Date(rev.booking_created_at).getTime() : undefined,
        isBooked: rev.is_booked || false, isArchived: rev.is_archived || false,
        bookedSourceId: rev.booked_source_id, isUploaded: rev.is_uploaded || false, uploadedSourceId: rev.uploaded_source_id, 
        bookedPriceRightMosul: rev.booked_price_right_mosul || 0, bookedPriceLeftMosul: rev.booked_price_left_mosul || 0, 
        bookedPriceOthers: rev.booked_price_others || 0, bookedPriceHammamAlAlil: rev.booked_price_hammam_alalil || 0,
        bookedPriceAlShoura: rev.booked_price_alshoura || 0, bookedPriceBaaj: rev.booked_price_baaj || 0,
        createdAt: new Date(rev.created_at).getTime(),
        familyMembers: (rev.family_members || []).map((m: any) => ({ id: m.id, relationship: m.relationship, fullName: m.full_name, surname: m.surname, mother_name: m.mother_name, dob: m.dob }))
      })));

      setOfficeRecords((offResult.data || []).map((off: any) => ({
        id: off.id, circleType: off.circle_type, headFullName: off.head_full_name, headSurname: off.head_surname,
        headMotherName: off.head_mother_name, headDob: off.head_dob, headPhone: off.head_phone,
        affiliation: off.affiliation, tableNumber: off.table_number, bookingImage: off.booking_image,
        bookingDate: off.booking_date, 
        bookingCreatedAt: off.booking_created_at ? new Date(off.booking_created_at).getTime() : undefined,
        isBooked: off.is_booked || false, isArchived: off.is_archived || false,
        bookedSourceId: off.booked_source_id, isUploaded: off.is_uploaded || false, uploadedSourceId: off.uploaded_source_id, 
        bookedPriceRightMosul: off.booked_price_right_mosul || 0, bookedPriceLeftMosul: off.booked_price_left_mosul || 0, 
        bookedPriceOthers: off.booked_price_others || 0, bookedPriceHammamAlAlil: off.booked_price_hammam_alalil || 0,
        bookedPriceAlShoura: off.booked_price_alshoura || 0, bookedPriceBaaj: off.booked_price_baaj || 0,
        createdAt: new Date(off.created_at).getTime(),
        familyMembers: (off.office_family_members || []).map((m: any) => ({ id: m.id, relationship: m.relationship, fullName: m.full_name, surname: m.surname, mother_name: m.mother_name, dob: m.dob }))
      })));

      setAllOfficeUsers((officeUsersResult.data || []).map((u: any) => ({
        ...u, 
        phone_number: u.phone_number, 
        username: u.username || u.office_name, // fallback لليوزر
        priceRightMosul: u.price_right_mosul, 
        priceLeftMosul: u.price_left_mosul,
        priceHammamAlAlil: u.price_hammam_alalil, 
        priceAlShoura: u.price_alshoura, 
        priceBaaj: u.price_baaj, 
        priceOthers: u.price_others
      })));

      setOfficeSettlements((settlementsResult.data || []).map((s: any) => ({
        id: s.id, office_id: s.office_id, amount: s.amount, transaction_date: s.transaction_date, recorded_by: s.recorded_by, notes: s.notes
      })));

    } catch (e: any) { 
      showToast(`فشل جلب البيانات: ${e.message}`, 'error'); 
    } 
    finally { setIsLoading(false); setIsSyncing(false); }
  };

  useEffect(() => { fetchAllData(); }, [loggedInUser]);

  const handleToggleBooking = async (type: 'reviewer' | 'office', id: string, initialState: boolean, sourceId?: string | null, imageData?: string | null, bookingDate?: string | null) => {
    try {
      const table = type === 'reviewer' ? 'reviewers' : 'office_records';
      const isBooking = !initialState;
      const payload: any = { is_booked: isBooking, booked_source_id: sourceId || null };
      
      if (isBooking) {
        payload.booking_created_at = new Date().toISOString();
        if (imageData) payload.booking_image = imageData;
        if (bookingDate) payload.booking_date = bookingDate;

        if (type === 'office') {
          const record = officeRecords.find(r => r.id === id);
          if (record) {
            const office = allOfficeUsers.find(u => u.office_name === record.affiliation);
            if (office) {
              // تثبيت السعر الفعلي للمكتب عند لحظة الحجز لمنع تغير المديونية مستقبلاً
              payload.booked_price_right_mosul = office.priceRightMosul || 0;
              payload.booked_price_left_mosul = office.priceLeftMosul || 0;
              payload.booked_price_hammam_alalil = office.priceHammamAlAlil || 0;
              payload.booked_price_alshoura = office.priceAlShoura || 0;
              payload.booked_price_baaj = office.priceBaaj || 0;
              payload.booked_price_others = office.priceOthers || 0;
            }
          }
        }
      } else {
        payload.booking_created_at = null; payload.booking_image = null; payload.booking_date = null;
        payload.booked_price_right_mosul = 0; payload.booked_price_left_mosul = 0; payload.booked_price_others = 0;
        payload.booked_price_hammam_alalil = 0; payload.booked_price_alshoura = 0; payload.booked_price_baaj = 0;
        payload.is_uploaded = false; payload.uploaded_source_id = null;
      }

      await supabase.from(table).update(payload).eq('id', id);
      showToast(initialState ? 'تم إلغاء الحجز' : 'تم النقل للسجلات المحجوزة وتثبيت السعر');
      await fetchAllData(true);
    } catch (err) { showToast('فشل تحديث حالة الحجز', 'error'); }
  };

  const handleUploadAndBook = async (id: string, imageData: string, type: 'reviewer' | 'office') => {
    showToast('جاري تحليل صورة الحجز ذكياً...', 'success');
    setIsSyncing(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const cleanBase64 = imageData.split(',')[1];
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        config: { responseMimeType: "application/json" },
        contents: {
          parts: [
            { inlineData: { mimeType: 'image/png', data: cleanBase64 } },
            { text: "استخرج تاريخ الحجز (booking_date) بصيغة YYYY-MM-DD فقط من صورة حجز البطاقة الوطنية. أجب بصيغة JSON." }
          ]
        }
      });
      
      const res = JSON.parse(response.text || '{}');
      const bookingDate = res.booking_date || new Date().toISOString().split('T')[0];
      const table = type === 'reviewer' ? 'reviewers' : 'office_records';
      
      const updatePayload: any = { is_booked: true, booking_image: imageData, booking_date: bookingDate, booking_created_at: new Date().toISOString() };
      
      if (type === 'office') {
        const record = officeRecords.find(r => r.id === id);
        if (record) {
          const office = allOfficeUsers.find(u => u.office_name === record.affiliation);
          if (office) {
            updatePayload.booked_price_right_mosul = office.priceRightMosul || 0;
            updatePayload.booked_price_left_mosul = office.priceLeftMosul || 0;
            updatePayload.booked_price_hammam_alalil = office.priceHammamAlAlil || 0;
            updatePayload.booked_price_alshoura = office.priceAlShoura || 0;
            updatePayload.booked_price_baaj = office.priceBaaj || 0;
            updatePayload.booked_price_others = office.priceOthers || 0;
          }
        }
      }

      await supabase.from(table).update(updatePayload).eq('id', id);
      showToast(`تم النقل للمحجوزة بنجاح مع تثبيت الأسعار`, 'success');
      await fetchAllData(true);
    } catch (e: any) {
      showToast('فشل تحليل الصورة بشكل كامل', 'error');
      await handleToggleBooking(type, id, false, null, imageData, new Date().toISOString().split('T')[0]);
    } finally { setIsSyncing(false); }
  };

  const handleSettleOffice = async (officeId: string, amount: number, notes: string) => {
    try {
      const { error } = await supabase.from('office_settlements').insert({
        office_id: officeId, amount, notes, recorded_by: ADMIN_USERNAME, transaction_date: new Date().toISOString()
      });
      if (error) throw error;
      showToast('تم تسجيل التسديد للمكتب بنجاح', 'success');
      await fetchAllData(true);
      setCurrentView('MANAGE_OFFICES');
    } catch (err) { showToast('فشل تسجيل التسديد', 'error'); }
  };

  const handleNavigate = useCallback((view: ViewType, data: any = null) => {
    if (currentView !== view) setViewHistory(prev => [...prev, { view: currentView, data: currentViewData }]);
    setCurrentView(view); setCurrentViewData(data); setIsSidebarOpen(false);
  }, [currentView, currentViewData]);

  const onGoBack = useCallback(() => {
    setEditingReviewer(null); setEditingOffice(null);
    if (viewHistory.length > 0) {
      const last = viewHistory.pop();
      setCurrentView(last!.view); setCurrentViewData(last!.data);
    } else setCurrentView(isAdmin ? 'ALL' : 'OFFICE_FORM');
  }, [viewHistory, isAdmin]);

  if (!loggedInUser) return <LoginScreen onLogin={handleLogin} errorMessage={loginError} isLoading={isLoading} />;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 font-cairo" dir="rtl">
      <Navbar onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} onRefresh={() => fetchAllData(true)} isSyncing={isSyncing} loggedInUser={loggedInUser} onLogout={handleLogout} />
      {showResetModal && (
        <div className="fixed inset-0 z-[5000] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-white p-8 rounded-[3rem] w-full max-sm text-center border-2 border-slate-900 shadow-2xl animate-scale-up">
            <h3 className="text-2xl font-black mb-4 text-red-600">تصفير النظام</h3>
            <p className="text-slate-500 mb-6 font-bold text-sm leading-relaxed">سيتم حذف كافة السجلات نهائياً. أدخل "تأكيد" للمتابعة.</p>
            <input type="text" value={resetConfirmText} onChange={e => setResetConfirmText(e.target.value)} placeholder="تأكيد" className="w-full p-4 mb-6 bg-slate-50 border-2 border-slate-200 rounded-2xl font-black text-center" />
            <div className="flex flex-col gap-2">
              <button disabled={resetConfirmText !== 'تأكيد'} onClick={async () => { setIsLoading(true); try { await supabase.from('reviewers').delete().neq('id', '0'); await supabase.from('office_records').delete().neq('id', '0'); showToast('تم التصفير'); await fetchAllData(true); setShowResetModal(false); } catch(e){} finally{setIsLoading(false);} }} className="w-full bg-red-600 text-white py-4 rounded-xl font-black">تصفير الآن</button>
              <button onClick={() => setShowResetModal(false)} className="w-full text-slate-400 font-bold py-2">إلغاء</button>
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-1 relative overflow-hidden">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} stats={stats} currentView={currentView} onNavigate={handleNavigate} onResetClick={() => setShowResetModal(true)} onLogout={handleLogout} loggedInUser={loggedInUser} />
        <main className="flex-1 p-3 md:p-6 w-full overflow-y-auto">
          <div className="max-w-7xl mx-auto pb-20">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-40 gap-4"><div className="animate-spin w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full shadow-lg"></div></div>
            ) : (
              <>
                {currentView === 'FORM' ? (
                  <ReviewerForm onSave={async (r) => { try { await supabase.from('reviewers').upsert({ id: r.id, head_full_name: r.headFullName, head_surname: r.headSurname, head_mother_name: r.headMotherName, head_dob: r.headDob, head_phone: r.headPhone, circle_type: r.circleType, paid_amount: r.paidAmount, remaining_amount: r.remainingAmount, notes: r.notes }); await supabase.from('family_members').delete().eq('reviewer_id', r.id); if (r.familyMembers.length) await supabase.from('family_members').insert(r.familyMembers.map(m => ({ reviewer_id: r.id, full_name: m.fullName, relationship: m.relationship, surname: m.surname, mother_name: m.mother_name, dob: m.dob }))); showToast('تم الحفظ'); await fetchAllData(true); if(editingReviewer){setEditingReviewer(null); setCurrentView('ALL');} } catch(e){}}} onGoBack={onGoBack} formatCurrency={formatCurrency} initialData={editingReviewer || undefined} isEditMode={!!editingReviewer} />
                ) : currentView === 'OFFICE_FORM' ? (
                  <OfficeForm onSave={async (r) => { try { await supabase.from('office_records').upsert({ id: r.id, head_full_name: r.headFullName, head_surname: r.headSurname, head_mother_name: r.headMotherName, head_dob: r.headDob, head_phone: r.headPhone, circle_type: r.circleType, affiliation: r.affiliation, table_number: r.tableNumber }); await supabase.from('office_family_members').delete().eq('office_record_id', r.id); if (r.familyMembers.length) await supabase.from('office_family_members').insert(r.familyMembers.map(m => ({ office_record_id: r.id, full_name: m.fullName, relationship: m.relationship, surname: m.surname, mother_name: m.mother_name, dob: m.dob }))); showToast('تم الحفظ'); await fetchAllData(true); if(editingOffice){setEditingOffice(null); setCurrentView('OFFICE_ALL');} } catch(e){}}} onGoBack={onGoBack} loggedInUser={loggedInUser} allOfficeUsers={allOfficeUsers} formatCurrency={formatCurrency} initialData={editingOffice || undefined} isEditMode={!!editingOffice} />
                ) : currentView === 'ALL' ? (
                  <ReviewerTable reviewers={activeReviewers} globalNameFrequency={{}} onDelete={async (id) => { try { await supabase.from('reviewers').delete().eq('id', id); showToast('تم الحذف'); await fetchAllData(true); } catch(e){}}} onUpdate={r => { setEditingReviewer(r); setCurrentView('FORM'); }} onToggleBooking={(id, s, sid) => handleToggleBooking('reviewer', id, s, sid)} onUploadAndBook={handleUploadAndBook} onToggleUploadStatus={async (id, s) => { try { await supabase.from('reviewers').update({ is_uploaded: !s }).eq('id', id); showToast('تم التحديث'); await fetchAllData(true); } catch(e){}}} bookingSources={bookingSources} loggedInUser={loggedInUser} showToast={showToast} formatCurrency={formatCurrency} onDeleteMember={async (rid, mid) => { try { await supabase.from('family_members').delete().eq('id', mid); showToast('تم الحذف'); await fetchAllData(true); } catch(e){}}} />
                ) : currentView === 'OFFICE_ALL' ? (
                  <OfficeTable records={activeOfficeRecords} globalNameFrequency={{}} onDelete={async (id) => { try { await supabase.from('office_records').delete().eq('id', id); showToast('تم الحذف'); await fetchAllData(true); } catch(e){}}} onUpdate={r => { setEditingOffice(r); setCurrentView('OFFICE_FORM'); }} onToggleBooking={(id, s, sid) => handleToggleBooking('office', id, s, sid)} onUploadAndBook={handleUploadAndBook} onToggleUploadStatus={async (id, s) => { try { await supabase.from('office_records').update({ is_uploaded: !s }).eq('id', id); showToast('تم التحديث'); await fetchAllData(true); } catch(e){}}} bookingSources={bookingSources} loggedInUser={loggedInUser} showToast={showToast} formatCurrency={formatCurrency} onDeleteMember={async (rid, mid) => { try { await supabase.from('office_family_members').delete().eq('id', mid); showToast('تم الحذف'); await fetchAllData(true); } catch(e){}}} allOfficeUsers={allOfficeUsers} />
                ) : currentView === 'COMPLETED_BOOKINGS' ? (
                  <CompletedBookings reviewers={reviewers} officeRecords={officeRecords} bookingSources={bookingSources} onGoBack={onGoBack} onUnbook={async (type, id) => handleToggleBooking(type, id, true)} onDelete={async (type, id) => { try { const table = type === 'reviewer' ? 'reviewers' : 'office_records'; await supabase.from(table).delete().eq('id', id); showToast('تم الحذف'); await fetchAllData(true); } catch(e){}}} onArchive={async (type, id) => { try { const table = type === 'reviewer' ? 'reviewers' : 'office_records'; await supabase.from(table).update({ is_archived: true }).eq('id', id); showToast('تم الأرشفة'); await fetchAllData(true); } catch(e){}}} loggedInUser={loggedInUser} />
                ) : currentView === 'ARCHIVE_BOOKINGS' ? (
                  <ArchiveBookings reviewers={reviewers} officeRecords={officeRecords} bookingSources={bookingSources} onGoBack={onGoBack} onUnarchive={async (type, id) => { try { const table = type === 'reviewer' ? 'reviewers' : 'office_records'; await supabase.from(table).update({ is_archived: false }).eq('id', id); showToast('تم إلغاء الأرشفة'); await fetchAllData(true); } catch(e){}}} onDelete={async (type, id) => { try { const table = type === 'reviewer' ? 'reviewers' : 'office_records'; await supabase.from(table).delete().eq('id', id); showToast('تم الحذف النهائي'); await fetchAllData(true); } catch(e){}}} loggedInUser={loggedInUser} />
                ) : currentView === 'MANAGE_OFFICES' ? (
                  <ManageOffices onOpenOfficeStatement={(off) => { setSelectedOfficeForAction(off); handleNavigate('OFFICE_STATEMENT'); }} showToast={showToast} loggedInUser={loggedInUser} onLogout={handleLogout} fetchAllData={fetchAllData} allOfficeUsers={allOfficeUsers} onGoBack={onGoBack} />
                ) : currentView === 'OFFICE_STATEMENT' ? (
                  <OfficeStatement office={selectedOfficeForAction} records={officeRecords} settlements={officeSettlements} onGoBack={onGoBack} formatCurrency={formatCurrency} onOpenSettle={() => handleNavigate('OFFICE_SETTLE')} />
                ) : currentView === 'OFFICE_SETTLE' ? (
                  <SettleOfficePage office={selectedOfficeForAction!} onGoBack={onGoBack} onSettle={handleSettleOffice} formatCurrency={formatCurrency} />
                ) : currentView === 'SETTINGS' ? (
                  <SettingsPage onNavigate={handleNavigate} onResetClick={() => setShowResetModal(true)} onGoBack={onGoBack} loggedInUser={loggedInUser} />
                ) : null}
              </>
            )}
          </div>
        </main>
      </div>
      {toast && <div className={`fixed bottom-6 right-6 p-4 rounded-xl shadow-lg text-white font-bold animate-scale-up z-[3000] ${toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'}`}>{toast.message}</div>}
    </div>
  );
};
export default App;
