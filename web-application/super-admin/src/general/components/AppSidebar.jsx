import React from 'react';
import { Layout, Menu, Button } from 'antd';
import { useNavigate, useLocation } from 'react-router-dom';

const { Sider } = Layout;
import {
  DashboardOutlined,
  ShopOutlined,
  TeamOutlined,
  DollarOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  BarChartOutlined,
  CalendarOutlined,
  CreditCardOutlined,
  IdcardOutlined,
  PictureOutlined,
} from '@ant-design/icons';
import { useTheme } from '../../theme/ThemeContext';
import gymezyLogo from '../../assets/logo/gymezy.png';

export const AppSidebar = ({
  collapsed = false,
  onCollapse,
  brandRedirect = '/admin/dashboard',
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isDarkMode } = useTheme();

  const menuItems = [
    {
      key: '/admin/dashboard',
      icon: <DashboardOutlined />,
      label: 'Dashboard',
    },
    {
      key: 'gyms-sub',
      icon: <ShopOutlined />,
      label: 'Gyms',
      children: [
        {
          key: '/admin/gyms?tab=approved',
          label: 'Approved',
        },
        {
          key: '/admin/gyms?tab=pending',
          label: 'Requests',
        },
        {
          key: '/admin/gyms?tab=on_hold',
          label: 'On Hold',
        },
        {
          key: '/admin/gyms?tab=rejected',
          label: 'Rejected',
        },
      ],
    },
    {
      key: '/admin/banners',
      icon: <PictureOutlined />,
      label: 'Banners & Ads',
    },
    {
      key: '/admin/customers',
      icon: <TeamOutlined />,
      label: 'Customers',
    },
    {
      key: '/admin/subscriptions',
      icon: <DollarOutlined />,
      label: 'Subscriptions',
    },
    {
      key: 'memberships-sub',
      icon: <IdcardOutlined />,
      label: 'Memberships',
      children: [
        {
          key: '/admin/memberships?tab=active',
          label: 'Active Members',
        },
        {
          key: '/admin/memberships?tab=expiring',
          label: 'Expiring Soon',
        },
        {
          key: '/admin/memberships?tab=switched_cancelled',
          label: 'Switched / Cancelled',
        },
      ],
    },
    {
      key: 'bookings-sub',
      icon: <CalendarOutlined />,
      label: 'Bookings',
      children: [
        {
          key: '/admin/bookings?type=session',
          label: 'Session Bookings',
        },
        {
          key: '/admin/bookings?type=group_class',
          label: 'Group Classes',
        },
      ],
    },
    {
      key: '/admin/payments',
      icon: <CreditCardOutlined />,
      label: 'Payments',
    },
    {
      key: '/admin/reports',
      icon: <BarChartOutlined />,
      label: 'Reports',
    },
  ];

  // Compute active key matching exact route and query parameter tab
  const getActiveKey = () => {
    if (location.pathname === '/admin/gyms') {
      const search = location.search || '?tab=approved';
      return `/admin/gyms${search}`;
    }
    if (
      location.pathname === '/admin/memberships' ||
      location.pathname === '/admin/membership'
    ) {
      const search = location.search || '?tab=active';
      return `/admin/memberships${search}`;
    }
    if (location.pathname === '/admin/bookings') {
      const search = location.search || '?type=session';
      return `/admin/bookings${search}`;
    }
    return location.pathname;
  };

  const activeKey = getActiveKey();

  return (
    <Sider
      collapsible
      collapsed={collapsed}
      onCollapse={onCollapse}
      trigger={null}
      width={260}
      collapsedWidth={80}
      style={{
        backgroundColor: isDarkMode ? '#0a0a0a' : '#ffffff',
        borderRight: `1px solid ${isDarkMode ? '#1e1e1e' : '#e2e8f0'}`,
        position: 'sticky',
        top: 0,
        height: '100vh',
        zIndex: 60,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        {/* Brand Header */}
        <div
          onClick={() => navigate(brandRedirect)}
          style={{
            height: 72,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: collapsed ? '0' : '0 20px',
            justifyContent: collapsed ? 'center' : 'flex-start',
            borderBottom: `1px solid ${isDarkMode ? '#1a1a1a' : '#e2e8f0'}`,
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
        >
          <img
            src={gymezyLogo}
            alt="GYMEZY"
            style={{
              height: 38,
              width: 38,
              objectFit: 'contain',
              flexShrink: 0,
            }}
          />
          {!collapsed && (
            <div style={{ lineHeight: 1.2, overflow: 'hidden' }}>
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 900,
                  letterSpacing: '1.5px',
                  color: isDarkMode ? '#ffffff' : '#0f172a',
                }}
              >
                GYMEZY
              </div>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: '0.8px',
                  color: isDarkMode ? '#818cf8' : '#4338ca',
                  textTransform: 'uppercase',
                }}
              >
                ADMIN PANEL
              </div>
            </div>
          )}
        </div>

        {/* Navigation Menu */}
        <div
          className="no-scrollbar"
          style={{
            flex: 1,
            padding: '12px 8px',
            overflowY: 'auto',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        >
          <Menu
            mode="inline"
            theme={isDarkMode ? 'dark' : 'light'}
            selectedKeys={[activeKey]}
            defaultOpenKeys={['gyms-sub']}
            onClick={({ key }) => navigate(key)}
            items={menuItems}
            style={{
              backgroundColor: 'transparent',
              borderRight: 'none',
              fontSize: 14,
              fontWeight: 500,
            }}
          />
        </div>

        {/* Collapse Toggle Footer */}
        <div
          style={{
            padding: '10px 12px',
            borderTop: `1px solid ${isDarkMode ? '#1a1a1a' : '#e2e8f0'}`,
          }}
        >
          <Button
            type="text"
            block
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => onCollapse(!collapsed)}
            style={{
              color: isDarkMode ? '#94a3b8' : '#64748b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'flex-start',
              gap: 8,
              fontSize: 13,
              fontWeight: 500,
              height: 36,
              padding: collapsed ? 0 : '0 10px',
            }}
          >
            {!collapsed && 'Collapse'}
          </Button>
        </div>
      </div>
    </Sider>
  );
};

export default AppSidebar;
