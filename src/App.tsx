import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ThemeProvider } from './context/ThemeContext';
import { AppShell } from './components/layout/AppShell';
import { NotificationsDrawer } from './components/overlays/NotificationsDrawer';
import { SettingsModal } from './components/overlays/SettingsModal';
import { QuickAddModal } from './components/overlays/QuickAddModal';
import { TodayPage } from './pages/TodayPage';
import { ShoppingPage } from './pages/ShoppingPage';
import { HomePetPage } from './pages/HomePetPage';
import { FinancePage } from './pages/FinancePage';
import { PlanPage } from './pages/PlanPage';
import {
  MOCK_AWAY_CHECKLIST,
  MOCK_CHORES,
  MOCK_EMERGENCY_CONTACTS,
  MOCK_EXPENSES,
  MOCK_FAVORITE_STORES,
  MOCK_HOUSEHOLD,
  MOCK_METER_READINGS,
  MOCK_NOTIFICATIONS,
  MOCK_PANTRY_ITEMS,
  MOCK_PARTNERS,
  MOCK_PET_CARE,
  MOCK_QUICK_SIGNALS,
  MOCK_SCHEDULE_EVENTS,
  MOCK_SHARED_TODOS,
  MOCK_SHOPPING_ITEMS,
  MOCK_VAULT_DOCUMENTS,
  MOCK_WEEK_DAYS,
  MOCK_WISHLIST_ITEMS,
} from './data/mockData';
import type {
  AppNotification,
  AwayChecklistItem,
  Chore,
  Expense,
  MeterReading,
  NavTabId,
  PantryItem,
  PartnerStatus,
  PetCare,
  PetCareTaskKey,
  QuickSignal,
  SharedTodo,
  ShoppingCategory,
  ShoppingItem,
  UserProfile,
  WishlistItem,
} from './types/synclife';
import { getEventsForDay } from './utils/householdLogic';

function formatCurrentTime(): string {
  const now = new Date();
  return now.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
}

function SyncLifeContent() {
  const [activeTab, setActiveTab] = useState<NavTabId>('today');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  // Local demo state (ready to replace with Firestore listeners in Antigravity)
  const currentUserId = MOCK_PARTNERS[0].id;
  const [partners, setPartners] = useState<UserProfile[]>(MOCK_PARTNERS);
  const [petCare, setPetCare] = useState<PetCare>(MOCK_PET_CARE);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>(MOCK_SHOPPING_ITEMS);
  const [wishlist, setWishlist] = useState<WishlistItem[]>(MOCK_WISHLIST_ITEMS);
  const [pantryItems, setPantryItems] = useState<PantryItem[]>(MOCK_PANTRY_ITEMS);
  const [chores, setChores] = useState<Chore[]>(MOCK_CHORES);
  const [meterReadings, setMeterReadings] = useState<MeterReading[]>(MOCK_METER_READINGS);
  const [awayModeActive, setAwayModeActive] = useState<boolean>(MOCK_HOUSEHOLD.awayModeActive);
  const [awayChecklist, setAwayChecklist] = useState<AwayChecklistItem[]>(MOCK_AWAY_CHECKLIST);
  const [expenses, setExpenses] = useState<Expense[]>(MOCK_EXPENSES);
  const [todos, setTodos] = useState<SharedTodo[]>(MOCK_SHARED_TODOS);
  const [notifications, setNotifications] = useState<AppNotification[]>(MOCK_NOTIFICATIONS);

  const currentUser = partners.find((p) => p.id === currentUserId) ?? partners[0];
  const unreadNotifications = notifications.filter((n) => !n.read).length;
  const todayEvents = getEventsForDay(MOCK_SCHEDULE_EVENTS, 0);

  const handleUpdateStatus = (status: PartnerStatus) => {
    const time = formatCurrentTime();
    setPartners((prev) =>
      prev.map((p) =>
        p.id === currentUserId ? { ...p, status, statusUpdatedAt: time } : p
      )
    );
  };

  const handleTogglePetTask = (key: PetCareTaskKey) => {
    const time = formatCurrentTime();
    setPetCare((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) => {
        if (task.key !== key) return task;
        const nextCompleted = !task.completed;
        return {
          ...task,
          completed: nextCompleted,
          completedBy: nextCompleted ? currentUser.firstName : undefined,
          completedAt: nextCompleted ? time : undefined,
        };
      }),
    }));
  };

  const handleSendSignal = (signal: QuickSignal) => {
    const nextNotification: AppNotification = {
      id: `notif-${Date.now()}`,
      householdId: MOCK_HOUSEHOLD.id,
      type: 'signal',
      title: `Szybki sygnał · ${signal.label}`,
      body: `${currentUser.firstName}: „${signal.message}”`,
      createdAt: `Dzisiaj, ${formatCurrentTime()}`,
      read: false,
      senderName: currentUser.firstName,
    };
    setNotifications((prev) => [nextNotification, ...prev]);
  };

  const handleToggleShoppingItem = (id: string) => {
    setShoppingItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  };

  const handleAddShoppingItem = (
    name: string,
    quantity: string,
    category: ShoppingCategory
  ) => {
    const nextItem: ShoppingItem = {
      id: `shop-${Date.now()}`,
      householdId: MOCK_HOUSEHOLD.id,
      name,
      quantity,
      category,
      checked: false,
      addedBy: currentUser.firstName,
    };
    setShoppingItems((prev) => [nextItem, ...prev]);
  };

  const handleFinishShopping = (boughtIds: string[], missingNames: string[]) => {
    const boughtSet = new Set(boughtIds);
    setShoppingItems((prev) => prev.filter((item) => !boughtSet.has(item.id)));

    const report: AppNotification = {
      id: `notif-${Date.now()}`,
      householdId: MOCK_HOUSEHOLD.id,
      type: 'shopping_report',
      title: 'Raport z zakupów · SyncLife',
      body:
        missingNames.length > 0
          ? `${currentUser.firstName} zakończył zakupy (${boughtIds.length} kupiono). Pozostało na liście:`
          : `${currentUser.firstName} kupił wszystkie ${boughtIds.length} pozycji z listy!`,
      missingItems: missingNames.length > 0 ? missingNames : undefined,
      createdAt: `Dzisiaj, ${formatCurrentTime()}`,
      read: false,
      senderName: currentUser.firstName,
    };
    setNotifications((prev) => [report, ...prev]);
  };

  const handleToggleWishlistPurchased = (id: string) => {
    setWishlist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, purchased: !item.purchased } : item))
    );
  };

  const handleAdjustPantry = (id: string, delta: number) => {
    setPantryItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextQty = Math.max(0, item.quantity + delta);
        const nextLevel: PantryItem['level'] =
          nextQty === 0 ? 'kończy się' : nextQty === 1 ? 'mało' : 'dużo';
        return { ...item, quantity: nextQty, level: nextLevel, updatedAt: 'Przed chwilą' };
      })
    );
  };

  const handlePushPantryToShopping = (itemName: string) => {
    handleAddShoppingItem(itemName, '1 szt.', 'Pieczywo i suche');
  };

  const handleToggleChore = (id: string) => {
    setChores((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, completed: !c.completed, lastDoneAt: !c.completed ? 'Przed chwilą' : c.lastDoneAt }
          : c
      )
    );
  };

  const handleAddMeterReading = (utility: MeterReading['utility'], value: number) => {
    setMeterReadings((prev) =>
      prev.map((r) =>
        r.utility === utility
          ? {
              ...r,
              previousValue: r.value,
              value,
              recordedAt: '07.12.2026',
            }
          : r
      )
    );
  };

  const handleToggleAwayItem = (id: string) => {
    setAwayChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  };

  const handleToggleBillPaid = (id: string) => {
    setExpenses((prev) =>
      prev.map((exp) => (exp.id === id ? { ...exp, isPaid: !exp.isPaid } : exp))
    );
  };

  const handleAddExpense = (
    title: string,
    amount: number,
    category: Expense['category']
  ) => {
    const nextExpense: Expense = {
      id: `exp-${Date.now()}`,
      householdId: MOCK_HOUSEHOLD.id,
      title,
      amount,
      category,
      paidById: currentUserId,
      date: '07.12',
    };
    setExpenses((prev) => [nextExpense, ...prev]);
  };

  const handleToggleTodo = (id: string) => {
    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const handleAddTodo = (title: string) => {
    const nextTodo: SharedTodo = {
      id: `td-${Date.now()}`,
      householdId: MOCK_HOUSEHOLD.id,
      title,
      completed: false,
      assigneeName: currentUser.firstName,
    };
    setTodos((prev) => [nextTodo, ...prev]);
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleMarkNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      currentUserName={currentUser.firstName}
      householdName={MOCK_HOUSEHOLD.name}
      petName={MOCK_HOUSEHOLD.petName}
      partners={partners}
      unreadNotifications={unreadNotifications}
      onOpenNotifications={() => setNotificationsOpen(true)}
      onOpenSettings={() => setSettingsOpen(true)}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        >
          {activeTab === 'today' && (
            <TodayPage
              partners={partners}
              currentUserId={currentUserId}
              onUpdateStatus={handleUpdateStatus}
              petCare={petCare}
              onTogglePetTask={handleTogglePetTask}
              todayEvents={todayEvents}
              quickSignals={MOCK_QUICK_SIGNALS}
              onSendSignal={handleSendSignal}
              onNavigatePlan={() => setActiveTab('plan')}
              onOpenQuickAdd={() => setQuickAddOpen(true)}
            />
          )}

          {activeTab === 'shopping' && (
            <ShoppingPage
              items={shoppingItems}
              onToggleItem={handleToggleShoppingItem}
              onAddItem={handleAddShoppingItem}
              onFinishShopping={handleFinishShopping}
              wishlist={wishlist}
              onToggleWishlistPurchased={handleToggleWishlistPurchased}
              favoriteStores={MOCK_FAVORITE_STORES}
            />
          )}

          {activeTab === 'home-pet' && (
            <HomePetPage
              petCare={petCare}
              onTogglePetTask={handleTogglePetTask}
              pantryItems={pantryItems}
              onAdjustPantry={handleAdjustPantry}
              onPushPantryToShopping={handlePushPantryToShopping}
              chores={chores}
              onToggleChore={handleToggleChore}
              meterReadings={meterReadings}
              onAddMeterReading={handleAddMeterReading}
              awayModeActive={awayModeActive}
              onToggleAwayMode={() => setAwayModeActive((v) => !v)}
              awayChecklist={awayChecklist}
              onToggleAwayItem={handleToggleAwayItem}
              emergencyContacts={MOCK_EMERGENCY_CONTACTS}
            />
          )}

          {activeTab === 'finance' && (
            <FinancePage
              expenses={expenses}
              weeklyBudgetLimit={MOCK_HOUSEHOLD.weeklyBudgetLimit}
              partners={partners}
              currentUserId={currentUserId}
              onToggleBillPaid={handleToggleBillPaid}
              onAddExpense={handleAddExpense}
              documents={MOCK_VAULT_DOCUMENTS}
            />
          )}

          {activeTab === 'plan' && (
            <PlanPage
              weekDays={MOCK_WEEK_DAYS}
              events={MOCK_SCHEDULE_EVENTS}
              todos={todos}
              onToggleTodo={handleToggleTodo}
              onAddTodo={handleAddTodo}
            />
          )}
        </motion.div>
      </AnimatePresence>

      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notifications}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onMarkRead={handleMarkNotificationRead}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        householdName={MOCK_HOUSEHOLD.name}
        inviteCode={MOCK_HOUSEHOLD.inviteCode}
      />

      <QuickAddModal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onAddShopping={handleAddShoppingItem}
        onAddExpense={handleAddExpense}
        onAddTodo={handleAddTodo}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <SyncLifeContent />
    </ThemeProvider>
  );
}
