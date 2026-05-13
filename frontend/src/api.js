import axios from "axios";

const api = axios.create({ baseURL: "/api/v1" });

// Attach stored JWT on every request
api.interceptors.request.use(config => {
  const token = sessionStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// On 401, wipe session and reload — but only when a token exists (expired session),
// not during login itself (where 401 means wrong password and should show an error).
api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401 && sessionStorage.getItem("token")) {
      sessionStorage.clear();
      window.location.reload();
    }
    return Promise.reject(err);
  },
);

export const login = (email, password) =>
  api.post("/auth/login", { email, password }).then(r => r.data);

export const getProducts    = (branchId) =>
  api.get("/products/", { params: branchId ? { branch_id: branchId } : {} }).then(r => r.data);
export const getAllProducts  = (branchId) =>
  api.get("/products/", { params: { all: true, ...(branchId ? { branch_id: branchId } : {}) } }).then(r => r.data);
export const createProduct      = (data)   => api.post("/products/", data).then(r => r.data);
export const updateProduct      = (id, data) => api.put(`/products/${id}`, data).then(r => r.data);
export const deleteProduct      = (id)     => api.delete(`/products/${id}`);
export const toggleProductVisibility = (id) => api.patch(`/products/${id}/visibility`).then(r => r.data);
export const checkout = (items, discount = 0) => api.post("/sales/checkout", { items, discount }).then(r => r.data);

export const getDashboard = (branchId) =>
  api.get("/dashboard/", { params: branchId ? { branch_id: branchId } : {} }).then(r => r.data);
export const getDashboardCharts = (branchId) =>
  api.get("/dashboard/charts", { params: branchId ? { branch_id: branchId } : {} }).then(r => r.data);
export const restockProduct = (id, data) => api.post(`/inventory/${id}/restock`, data).then(r => r.data);
export const getSales = (period = "all", branchId) =>
  api.get("/sales/", { params: { period, ...(branchId ? { branch_id: branchId } : {}) } }).then(r => r.data);

export const getReturns = (branchId) =>
  api.get("/returns/", { params: branchId ? { branch_id: branchId } : {} }).then(r => r.data);
export const getDefects = (branchId) =>
  api.get("/defects/", { params: branchId ? { branch_id: branchId } : {} }).then(r => r.data);
export const lookupReturn = (code) => api.get(`/returns/lookup/${code}`).then(r => r.data);
export const processReturn = (data) => api.post("/returns/", data).then(r => r.data);

export const getCategories   = ()       => api.get("/categories/").then(r => r.data);
export const createCategory  = (data)   => api.post("/categories/", data).then(r => r.data);
export const deleteCategory  = (id)     => api.delete(`/categories/${id}`);
export const getUnits        = ()       => api.get("/units/").then(r => r.data);
export const createUnit      = (data)   => api.post("/units/", data).then(r => r.data);
export const deleteUnit      = (id)     => api.delete(`/units/${id}`);

export const getUsers = () => api.get("/users/").then(r => r.data);
export const createUser = (data) => api.post("/users/", data).then(r => r.data);
export const updateUser = (id, data) => api.put(`/users/${id}`, data).then(r => r.data);
export const deleteUser = (id) => api.delete(`/users/${id}`);

export const getProductNames    = ()     => api.get("/product-names/").then(r => r.data);
export const createProductName  = (data) => api.post("/product-names/", data).then(r => r.data);
export const deleteProductName  = (id)   => api.delete(`/product-names/${id}`);

export const getBranches    = ()         => api.get("/branches/").then(r => r.data);
export const createBranch   = (data)     => api.post("/branches/", data).then(r => r.data);
export const updateBranch   = (id, data) => api.put(`/branches/${id}`, data).then(r => r.data);
export const deleteBranch   = (id)       => api.delete(`/branches/${id}`);
