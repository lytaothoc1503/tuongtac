/**
 * Nhật Tinh Ngao — REST API client (JWT).
 * Chỉ lưu JWT + theme + currency trong localStorage.
 */
(function (global) {
  'use strict';

  var TOKEN_KEY = 'ntn_jwt_token';
  var API_BASE = (global.__NTN_API_BASE__ || '').replace(/\/$/, '') || '';

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (_) { return ''; }
  }

  function setToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  }

  async function request(path, options) {
    options = options || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    var token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    var res = await fetch(API_BASE + path, Object.assign({}, options, {
      headers: headers,
      body: options.body != null && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body
    }));
    var data = null;
    var text = await res.text();
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = { raw: text }; }
    if (!res.ok) {
      var err = new Error((data && (data.error || data.message)) || ('HTTP ' + res.status));
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  var ApiClient = {
    TOKEN_KEY: TOKEN_KEY,
    getToken: getToken,
    setToken: setToken,
    clearToken: function () { setToken(''); },

    health: function () { return request('/api/health'); },

    register: function (payload) {
      return request('/api/auth/register', { method: 'POST', body: payload }).then(function (data) {
        if (data.token) setToken(data.token);
        return data;
      });
    },
    login: function (payload) {
      return request('/api/auth/login', { method: 'POST', body: payload }).then(function (data) {
        if (data.token) setToken(data.token);
        return data;
      });
    },
    me: function () { return request('/api/auth/me'); },
    logout: function () { setToken(''); return Promise.resolve({ ok: true }); },

    changePassword: function (payload) {
      return request('/api/account/change-password', { method: 'POST', body: payload });
    },
    toggle2fa: function (payload) {
      return request('/api/account/toggle-2fa', { method: 'POST', body: payload || {} });
    },
    regenerateApiKey: function () {
      return request('/api/account/regenerate-api-key', { method: 'POST', body: {} });
    },

    listServices: function (platform) {
      var q = platform ? ('?platform=' + encodeURIComponent(platform)) : '';
      return request('/api/services' + q);
    },
    listActivities: function () { return request('/api/services/meta/activities'); },

    listOrders: function (params) {
      params = params || {};
      var qs = new URLSearchParams();
      if (params.status) qs.set('status', params.status);
      if (params.q) qs.set('q', params.q);
      var s = qs.toString();
      return request('/api/orders' + (s ? '?' + s : ''));
    },
    createOrder: function (payload) {
      return request('/api/orders', { method: 'POST', body: payload });
    },
    cancelOrder: function (code) {
      return request('/api/orders/' + encodeURIComponent(code) + '/cancel', { method: 'POST', body: {} });
    },
    refillOrder: function (code) {
      return request('/api/orders/' + encodeURIComponent(code) + '/refill', { method: 'POST', body: {} });
    },

    vietqrInfo: function (amount) {
      return request('/api/payments/vietqr-info?amount=' + encodeURIComponent(amount || 0));
    },
    listDeposits: function () { return request('/api/payments/deposits'); },
    demoTopup: function (payload) {
      return request('/api/payments/demo-topup', { method: 'POST', body: payload });
    },

    listTickets: function () { return request('/api/tickets'); },
    createTicket: function (payload) {
      return request('/api/tickets', { method: 'POST', body: payload });
    },
    replyTicket: function (id, message) {
      return request('/api/tickets/' + id + '/reply', { method: 'POST', body: { message: message } });
    },
    closeTicket: function (id) {
      return request('/api/tickets/' + id + '/close', { method: 'POST', body: {} });
    },

    affiliateMe: function () { return request('/api/affiliate/me'); },
    affiliateWithdraw: function (payload) {
      return request('/api/affiliate/withdraw', { method: 'POST', body: payload });
    },

    adminStats: function () { return request('/api/admin/stats'); },
    adminUsers: function (q) {
      return request('/api/admin/users' + (q ? ('?q=' + encodeURIComponent(q)) : ''));
    },
    adminAdjustBalance: function (userId, payload) {
      return request('/api/admin/users/' + userId + '/balance', { method: 'POST', body: payload });
    },
    adminOrders: function (status) {
      return request('/api/admin/orders' + (status ? ('?status=' + encodeURIComponent(status)) : ''));
    },
    adminSetOrderStatus: function (code, status) {
      return request('/api/admin/orders/' + encodeURIComponent(code) + '/status', {
        method: 'POST',
        body: { status: status }
      });
    },
    adminCreateActivity: function (payload) {
      return request('/api/admin/activities', { method: 'POST', body: payload });
    }
  };

  global.ApiClient = ApiClient;
  global.NTNApi = ApiClient;
})(window);
