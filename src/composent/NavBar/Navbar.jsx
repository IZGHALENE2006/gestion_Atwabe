import useMediaQuery from '../../hooks/useMediaQuery.js';
import { useEffect, useRef, useState } from 'react';
import { 
  IoMenuOutline, IoCloseOutline, IoAppsOutline, IoGridOutline, IoPeopleOutline, IoPeopleCircleOutline, IoCartOutline,
  IoBarChartOutline, IoCardOutline, IoReceiptOutline, IoDocumentTextOutline,
  IoPersonOutline, IoLogOutOutline, IoSettingsOutline, IoPricetagsOutline, IoBusinessOutline, IoLayersOutline, IoCutOutline, IoConstructOutline, IoColorPaletteOutline
} from "react-icons/io5";
import { useSelector, useDispatch } from 'react-redux';
import { NavLink, useMatch, useNavigate } from 'react-router-dom';
import { logoutAdmin } from '../../slices/SliceLoginAdmin';
import { canOpenEmployeePage } from '../../../shared/employeePermissions.js';
import {Box} from "lucide-react"
import { IoCashOutline, IoWalletOutline } from "react-icons/io5";
import { useTranslation } from "react-i18next";
export default function Sidebar() {
  const { t, i18n } = useTranslation();
  const isArabic = i18n.language === "ar";
  const addingInvoice = Boolean(useMatch('/Home/Facture/new'));
  const [isExpanded, setIsExpanded] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const { user, role } = useSelector(state => state.LoginAdmin);

  const isMobile = useMediaQuery('(max-width: 1023px)');
  const [mobileOpen, setMobileOpen] = useState(false);
  const panelRef = useRef(null);
  const expanded = isMobile || isExpanded;
  const Panel = isMobile ? 'dialog' : 'aside';
  useEffect(() => {
    if (!isMobile || !mobileOpen) return;
    const panel = panelRef.current;
    const previousOverflow = document.body.style.overflow;
    panel.showModal();
    document.body.style.overflow = 'hidden';
    return () => { panel.close(); document.body.style.overflow = previousOverflow; };
  }, [isMobile, mobileOpen]);

  const closeNavigation = event => {
    if (!isMobile) return;
    if (event.target.closest('a')) { setMobileOpen(false); setProfileOpen(false); }
    if (event.target === event.currentTarget) {
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setMobileOpen(false);
    }
  };
  const dispatch = useDispatch();
  const nav = useNavigate();


  const handleProfileClick = () => {
    setProfileOpen(!profileOpen);
  }

  function HanleLogoutAdmin() {
    dispatch(logoutAdmin());
    nav('/LoginAdmin');
  }

  return (
    <>
      <button type="button" className="app-menu-trigger" data-open-navigation aria-label={t('responsive.openMenu')} aria-expanded={isMobile && mobileOpen} aria-controls="app-sidebar" onClick={() => setMobileOpen(true)}><IoMenuOutline size={24} aria-hidden="true" /></button>
      <Panel ref={panelRef} id="app-sidebar" data-app-sidebar data-expanded={expanded} aria-label={t('responsive.navigation')}
        onMouseEnter={() => { if (!isMobile) setIsExpanded(true); }}
        onMouseLeave={() => { if (!isMobile) setIsExpanded(false); }}
        onClick={closeNavigation}
        onCancel={event => { event.preventDefault(); setMobileOpen(false); }}
        className="app-sidebar bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
              {/* Logo */}
        <div className="app-sidebar-brand flex shrink-0 items-center h-20 px-6">
          <div className="bg-primary-100 text-primary-600 dark:bg-primary-500/15 dark:text-primary-300 p-2 rounded-xl min-w-10 h-10 flex items-center justify-center">
            {isMobile ? <Box /> : <button type="button" className="app-sidebar-expand" aria-label={t('responsive.toggleMenu')} aria-expanded={expanded} onClick={() => setIsExpanded(value => !value)}>{expanded ? <Box aria-hidden="true" /> : <IoMenuOutline aria-hidden="true" />}</button>}
          </div>
          <span className={`${isArabic ? 'mr-4' : 'ml-4'} font-black text-slate-800 dark:text-slate-100 text-lg transition-opacity duration-300 whitespace-nowrap
            ${expanded ? 'opacity-100' : 'opacity-0'}`}>
            STOCK <span className='text-[#19b393]'>PRO</span>
          </span>
        </div>

        {isMobile && <button type="button" className="app-menu-close" data-close-navigation aria-label={t('responsive.closeMenu')} onClick={() => setMobileOpen(false)}><IoCloseOutline size={24} aria-hidden="true" /></button>}
        {/* Nav Links */}

        <nav className="min-h-0 grow overflow-x-hidden overflow-y-auto px-3 mt-4 space-y-1.5 pb-3">
          <NavItem to="/Home/pagination" icon={<IoAppsOutline size={22} />} label={t("pageNavigation.title")} expanded={expanded} />

          {role === 'admin' && <NavItem to="/Home/Dashboard" icon={<IoBarChartOutline size={22} />} label={t("nav.dashboard")} expanded={expanded} />}
          <NavItem to="/Home/Categories" icon={<IoPricetagsOutline size={22} />} label={t("nav.categories")} expanded={expanded} />
          <NavItem to="/Home/products" icon={<IoGridOutline size={22} />} label={t("nav.products")} expanded={expanded} />
          <NavItem to="/Home/Atwabe" icon={<IoLayersOutline size={22} />} label={t("fabrics.title")} expanded={expanded} />
          <NavItem to="/Home/SfifaStock" icon={<IoColorPaletteOutline size={22} />} label={t("sfifaStock.title")} expanded={expanded} />
          <NavItem to="/Home/Fesla" icon={<IoCutOutline size={22} />} label={t("fesla.title")} expanded={expanded} />
          <NavItem to="/Home/Khadama" icon={<IoConstructOutline size={22} />} label={t("workers.title")} expanded={expanded} />
          {role === 'admin' && <NavItem to="/Home/employees/EmployeeDashboard" icon={<IoPeopleOutline size={22} />} label={t("nav.employees")} expanded={expanded} />}
         {role === 'admin' && <NavItem to="/Home/Fornisseur" icon={<IoBusinessOutline size={22} />} label={t("nav.suppliers")} expanded={expanded} />}

          <NavItem to="/Home/Caisse" icon={<IoCartOutline size={22} />} label={t("nav.cashier")} expanded={expanded} />
          <NavItem to="/Home/Facture" icon={<IoReceiptOutline size={22} />} label={t("nav.invoices")} expanded={expanded} end={addingInvoice} />
          <NavItem to="/Home/Clients" icon={<IoPeopleCircleOutline size={22} />} label={t("clients.title")} expanded={expanded} />
          {role === 'admin' && <NavItem to="/Home/invoice-settings" icon={<IoSettingsOutline size={22} />} label={t("invoiceSettings.title")} expanded={expanded} />}
          <NavItem to="/Home/Profit/Ventes" icon={<IoCardOutline size={22} />} label={t("nav.profits")} expanded={expanded} />
          <NavItem to="/Home/SideExpenses" icon={<IoCashOutline size={22} />} label={t("sideExpenses.title")} expanded={expanded} />
      
          {['admin', 'Employe'].includes(role) && (
            <NavItem
              to="/Home/cridit/add"
              icon={<IoWalletOutline size={22} />}
              label={t("nav.creditManagement")}
              expanded={expanded}
            />
          )}
        </nav>


        {/* Profile Section */}
        <div className="shrink-0 p-4 border-t border-slate-100 dark:border-slate-800 relative">
          <button type="button" className="app-sidebar-profile flex w-full items-center cursor-pointer p-2 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-start" aria-label={t("nav.profile")} aria-expanded={profileOpen} onClick={handleProfileClick}>
            <div className="min-w-10 h-10 rounded-xl bg-[#19b393]/20 border border-primary-100 dark:border-primary-900/30 flex items-center justify-center text-[#19b393] font-bold">
              <IoPersonOutline size={20} />
            </div>
            <div className={`${isArabic ? 'mr-3' : 'ml-3'} transition-opacity duration-300 ${expanded ? 'opacity-100' : 'opacity-0'}`}>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap capitalize">{user?.name || t("nav.user")}</p>
              <p className="text-[10px] text-[#19b393] font-black uppercase tracking-wider">{role}</p>
            </div>
          </button>

          {/* Dropdown Menu */}
          {profileOpen && expanded && (
            <div className={`absolute bottom-20 w-48 bg-white dark:bg-slate-800 shadow-2xl rounded-2xl border border-slate-100 dark:border-slate-700 overflow-hidden animate-in fade-in slide-in-from-bottom-2 ${isArabic ? 'right-4' : 'left-4'}`}>
              <NavLink
                to="/Home/profile"
                onClick={() => setProfileOpen(false)}
                className="flex items-center w-full px-4 py-3 text-sm font-medium
                           text-slate-600 dark:text-slate-300
                           hover:bg-slate-50 dark:hover:bg-slate-700/50
                           hover:text-[#19b393] transition"
              >
                <IoSettingsOutline className={isArabic ? "ml-3" : "mr-3"} size={18}/>
                {t("nav.profile")}
              </NavLink>

              <button className="flex items-center w-full px-4 py-3 text-sm font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition" onClick={HanleLogoutAdmin}>
                <IoLogOutOutline className={isArabic ? "ml-3" : "mr-3"} size={18}/> {t("nav.logout")}
              </button>
            </div>
          )}
        </div>
      </Panel>
    </>
  );
}

// NavItem Helper
function NavItem({ to, icon, label, expanded, end = false }) {
  const { user, role } = useSelector(state => state.LoginAdmin);
  if (!canOpenEmployeePage(role, user, to)) return null;
  return (
    <NavLink 
      to={to}
      aria-label={label}
      title={!expanded ? label : undefined}
      end={end}
      className={({ isActive }) => `
        flex items-center h-12 rounded-xl transition-all duration-200 
        ${isActive 
          ? 'bg-primary-100 text-primary-800 dark:bg-primary-500/15 dark:text-primary-300'
          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
        }
      `}
    >
      <div className="min-w-14 flex justify-center items-center">
        {icon}
      </div>
      <span className={`font-bold text-sm transition-opacity duration-300 whitespace-nowrap
        ${expanded ? 'opacity-100' : 'opacity-0'}`}>
        {label}
      </span>
    </NavLink>
  );
}
