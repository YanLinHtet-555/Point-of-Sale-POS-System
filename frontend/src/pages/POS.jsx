import { useState, useEffect, useRef, useCallback } from "react";
import Barcode from "react-barcode";
import { getProducts, checkout } from "../api";
import BarcodeScanner from "../components/BarcodeScanner";

export default function POS() {
  const [products, setProducts]           = useState([]);
  const [cart, setCart]                   = useState([]);
  const [receipt, setReceipt]             = useState(null);
  const [loading, setLoading]             = useState(false);
  const [discountAmt, setDiscountAmt]     = useState(0);
  const [discountPct, setDiscountPct]     = useState(0);
  const [paymentType, setPaymentType]     = useState("cash");
  const [cashReceived, setCashReceived]   = useState("");
  const [scanInput, setScanInput]         = useState("");
  const [scanFeedback, setScanFeedback]   = useState(null);
  const [checkoutError, setCheckoutError] = useState("");
  const [showCamera,   setShowCamera]     = useState(false);

  const scanRef       = useRef(null);
  const feedbackTimer = useRef(null);

  const loadProducts = () => getProducts().then(setProducts);
  useEffect(() => { loadProducts(); }, []);

  useEffect(() => {
    const refocus = (e) => {
      if (e.target.closest(".no-refocus")) return;
      scanRef.current?.focus();
    };
    document.addEventListener("click", refocus);
    return () => document.removeEventListener("click", refocus);
  }, []);

  const showFeedback = (type, message) => {
    setScanFeedback({ type, message });
    clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setScanFeedback(null), 2000);
  };

  const addToCart = useCallback((product, source = "click") => {
    if (product.stock_qty === 0) {
      if (source === "scan") showFeedback("error", `"${product.name}" is out of stock`);
      return;
    }
    setCart(prev => {
      const existing   = prev.find(i => i.product.id === product.id);
      const currentQty = existing?.qty ?? 0;
      if (currentQty >= product.stock_qty) {
        if (source === "scan") showFeedback("error", `Max stock reached for "${product.name}"`);
        return prev;
      }
      if (source === "scan") showFeedback("ok", `${product.name} added`);
      if (existing) return prev.map(i => i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i);
      return [...prev, { product, qty: 1 }];
    });
  }, []);

  const handleScanEnter = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const code = scanInput.trim();
    setScanInput("");
    if (!code) return;
    const product = products.find(p => p.barcode === code);
    if (!product) { showFeedback("error", `Barcode "${code}" not found`); return; }
    addToCart(product, "scan");
  };

  const handleCameraScan = (code) => {
    setShowCamera(false);
    const product = products.find(p => p.barcode === code);
    if (!product) { showFeedback("error", `Barcode "${code}" not found`); return; }
    addToCart(product, "scan");
    setTimeout(() => scanRef.current?.focus(), 100);
  };

  const removeFromCart = (productId) => setCart(prev => prev.filter(i => i.product.id !== productId));

  const updateQty = (productId, qty) => {
    const num     = parseInt(qty);
    if (isNaN(num) || num < 1) return;
    const product = products.find(p => p.id === productId);
    if (num > product.stock_qty) return;
    setCart(prev => prev.map(i => i.product.id === productId ? { ...i, qty: num } : i));
  };

  const subtotal     = cart.reduce((sum, i) => sum + parseFloat(i.product.price) * i.qty, 0);
  const pctAmount    = Math.round(subtotal * discountPct / 100 * 100) / 100;
  const totalDiscount = Math.min(discountAmt + pctAmount, subtotal);
  const total        = Math.max(subtotal - totalDiscount, 0);

  const cashNum  = parseFloat(cashReceived) || 0;
  const change   = cashNum - total;

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (paymentType === "cash" && cashReceived && cashNum < total) return;
    setLoading(true);
    setCheckoutError("");
    try {
      const order = await checkout(cart.map(i => ({ product_id: i.product.id, qty: i.qty })), totalDiscount);
      setReceipt({ order, items: cart, subtotal, discountAmt, discountPct, totalDiscount, paymentType, cashReceived: cashNum });
      setCart([]);
      setDiscountAmt(0);
      setDiscountPct(0);
      setCashReceived("");
      setPaymentType("cash");
      loadProducts();
    } catch (err) {
      setCheckoutError(err.response?.data?.detail || "Checkout failed");
    } finally {
      setLoading(false);
    }
  };

  if (receipt) {
    return <Receipt receipt={receipt} onClose={() => { setReceipt(null); setTimeout(() => scanRef.current?.focus(), 50); }} />;
  }

  return (
    <div className="page-enter" style={{ maxWidth: 1100, margin: "0 auto" }}>

      {showCamera && (
        <BarcodeScanner onScan={handleCameraScan} onClose={() => setShowCamera(false)} />
      )}

      {/* Scanner bar */}
      <div style={{
        background: "var(--surface)", borderRadius: "var(--radius)",
        padding: "10px 16px", marginBottom: 20,
        boxShadow: "var(--shadow-xs)", border: "1px solid var(--border)",
        display: "flex", alignItems: "center", gap: 12,
      }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", whiteSpace: "nowrap", textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Barcode
        </span>
        <div style={{ flex: 1 }}>
          <input
            ref={scanRef}
            autoFocus
            type="text"
            placeholder="Scan or type barcode and press Enter"
            value={scanInput}
            onChange={e => setScanInput(e.target.value)}
            onKeyDown={handleScanEnter}
            style={{ borderColor: "var(--primary)", fontSize: 13 }}
          />
        </div>
        <button
          onClick={() => setShowCamera(true)}
          title="Scan with camera"
          style={{
            background: "var(--primary)", color: "#ffffff",
            border: "none", borderRadius: "var(--radius-sm)",
            padding: "6px 12px", fontSize: 13, fontWeight: 600,
            display: "flex", alignItems: "center", gap: 5,
            whiteSpace: "nowrap", flexShrink: 0,
          }}
        >
          📷 Camera
        </button>
        {scanFeedback && (
          <div style={{
            padding: "5px 12px", borderRadius: "var(--radius-sm)",
            fontWeight: 500, fontSize: 13, whiteSpace: "nowrap",
            background: scanFeedback.type === "ok" ? "var(--success-bg)" : "var(--danger-bg)",
            color: scanFeedback.type === "ok" ? "var(--success)" : "var(--danger)",
            border: `1px solid ${scanFeedback.type === "ok" ? "#bbf7d0" : "#fecaca"}`,
          }}>
            {scanFeedback.message}
          </div>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 20 }}>

        {/* Product grid */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 12 }}>
            Products
          </div>
          <div className="anim-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(155px, 1fr))", gap: 10 }}>
            {products.map(p => {
              const inCart     = cart.find(i => i.product.id === p.id);
              const outOfStock = p.stock_qty === 0;
              return (
                <div
                  key={p.id}
                  onClick={() => addToCart(p, "click")}
                  className="card-lift"
                  style={{
                    background: "var(--surface)",
                    borderRadius: "var(--radius)",
                    padding: "14px 16px",
                    cursor: outOfStock ? "not-allowed" : "pointer",
                    boxShadow: "var(--shadow-xs)",
                    opacity: outOfStock ? 0.45 : 1,
                    border: inCart ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                    position: "relative",
                  }}
                >
                  {inCart && (
                    <span style={{
                      position: "absolute", top: 8, right: 8,
                      background: "var(--primary)", color: "#fff",
                      borderRadius: "50%", width: 20, height: 20,
                      fontSize: 11, fontWeight: 700,
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}>{inCart.qty}</span>
                  )}
                  <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)", marginBottom: 6, paddingRight: inCart ? 20 : 0 }}>{p.name}</div>
                  {p.barcode && (
                    <div style={{ fontSize: 11, color: "var(--text-light)", fontFamily: "monospace", marginBottom: 5 }}>{p.barcode}</div>
                  )}
                  <div style={{ color: "var(--primary)", fontWeight: 700, fontSize: 16 }}>{Number(p.price).toLocaleString()} ks</div>
                  <div style={{ fontSize: 11, marginTop: 5, color: p.stock_qty <= p.reorder_level ? "var(--danger)" : "var(--text-light)" }}>
                    Stock: {p.stock_qty}
                  </div>
                </div>
              );
            })}
            {products.length === 0 && (
              <p style={{ color: "var(--text-muted)", gridColumn: "1/-1", fontSize: 13 }}>No products yet. Add some in the Products tab.</p>
            )}
          </div>
        </div>

        {/* Cart */}
        <div className="no-refocus" style={{
          background: "var(--surface)", borderRadius: "var(--radius)",
          padding: 18, boxShadow: "var(--shadow-xs)", border: "1px solid var(--border)",
          alignSelf: "start",
        }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 14 }}>
            Cart{cart.length > 0 && <span style={{ marginLeft: 6, color: "var(--primary)" }}>{cart.length}</span>}
          </div>

          {cart.length === 0 ? (
            <p style={{ color: "var(--text-light)", textAlign: "center", padding: "28px 0", fontSize: 13 }}>
              Scan or click a product to add
            </p>
          ) : (
            <>
              {cart.map(item => (
                <div key={item.product.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.product.name}</div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{Number(item.product.price).toLocaleString()} ks</div>
                  </div>
                  <input type="number" min={1} max={item.product.stock_qty} value={item.qty}
                    onChange={e => updateQty(item.product.id, e.target.value)}
                    style={{ width: 48, textAlign: "center", padding: "5px 4px" }} />
                  <div style={{ width: 72, textAlign: "right", fontSize: 13, fontWeight: 600, color: "var(--text)" }}>
                    {(Number(item.product.price) * item.qty).toLocaleString()} ks
                  </div>
                  <button onClick={() => removeFromCart(item.product.id)}
                    style={{ background: "var(--surface-3)", color: "var(--text-muted)", padding: "4px 8px", fontSize: 12 }}>
                    ×
                  </button>
                </div>
              ))}
              <div style={{ borderTop: "1px solid var(--border)", marginTop: 14, paddingTop: 14 }}>

                {/* Discount inputs */}
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
                  Discount
                </div>
                <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                  <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 4 }}>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={discountPct || ""}
                      placeholder="0"
                      onChange={e => {
                        const val = parseFloat(e.target.value) || 0;
                        setDiscountPct(Math.min(Math.max(val, 0), 100));
                      }}
                      style={{ flex: 1, textAlign: "right", padding: "5px 8px" }}
                    />
                    <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>%</span>
                  </div>
                  <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 4 }}>
                    <input
                      type="number"
                      min={0}
                      value={discountAmt || ""}
                      placeholder="0"
                      onChange={e => {
                        const val = parseFloat(e.target.value) || 0;
                        setDiscountAmt(Math.max(val, 0));
                      }}
                      style={{ flex: 1, textAlign: "right", padding: "5px 8px" }}
                    />
                    <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>ks</span>
                  </div>
                </div>

                {/* Subtotal + discount summary */}
                {totalDiscount > 0 && (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--text-muted)", marginBottom: 4 }}>
                      <span>Subtotal</span>
                      <span>{subtotal.toLocaleString()} ks</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--danger)", marginBottom: 8 }}>
                      <span>
                        Discount
                        {discountPct > 0 && discountAmt > 0 && ` (${discountPct}% + ks)`}
                        {discountPct > 0 && discountAmt === 0 && ` (${discountPct}%)`}
                      </span>
                      <span>− {totalDiscount.toLocaleString()} ks</span>
                    </div>
                  </>
                )}

                {/* Final total */}
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 16, color: "var(--text)" }}>
                  <span>Total</span>
                  <span>{total.toLocaleString()} ks</span>
                </div>

                {/* Payment type */}
                <div style={{ marginTop: 14 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
                    Payment
                  </div>
                  <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                    {["cash", "banking"].map(type => (
                      <button
                        key={type}
                        onClick={() => { setPaymentType(type); setCashReceived(""); }}
                        style={{
                          flex: 1, padding: "7px 0", borderRadius: "var(--radius-sm)",
                          fontWeight: 600, fontSize: 12, cursor: "pointer",
                          border: paymentType === type ? "2px solid var(--primary)" : "1px solid var(--border)",
                          background: paymentType === type ? "var(--primary-light)" : "var(--surface-2)",
                          color: paymentType === type ? "var(--primary)" : "var(--text-muted)",
                          textTransform: "capitalize",
                        }}
                      >{type}</button>
                    ))}
                  </div>

                  {/* Cash received + change */}
                  {paymentType === "cash" && (
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                        <input
                          type="number"
                          min={0}
                          value={cashReceived}
                          placeholder="Cash received"
                          onChange={e => setCashReceived(e.target.value)}
                          style={{ flex: 1, textAlign: "right", padding: "6px 8px" }}
                        />
                        <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>ks</span>
                      </div>
                      {cashReceived !== "" && (
                        <div style={{
                          display: "flex", justifyContent: "space-between",
                          padding: "8px 10px", borderRadius: "var(--radius-sm)",
                          background: change >= 0 ? "var(--success-bg)" : "var(--danger-bg)",
                          border: `1px solid ${change >= 0 ? "#bbf7d0" : "#fecaca"}`,
                        }}>
                          <span style={{ fontSize: 13, fontWeight: 600, color: change >= 0 ? "var(--success)" : "var(--danger)" }}>
                            {change >= 0 ? "Change" : "Short"}
                          </span>
                          <span style={{ fontSize: 13, fontWeight: 700, color: change >= 0 ? "var(--success)" : "var(--danger)" }}>
                            {Math.abs(change).toLocaleString()} ks
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Banking */}
                  {paymentType === "banking" && (
                    <div style={{
                      padding: "8px 10px", borderRadius: "var(--radius-sm)",
                      background: "var(--primary-light)", border: "1px solid #bfdbfe",
                      fontSize: 12, fontWeight: 600, color: "var(--primary)", textAlign: "center",
                    }}>
                      Payment via Banking Transfer
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {checkoutError && <p style={{ color: "var(--danger)", marginTop: 10, fontSize: 12 }}>{checkoutError}</p>}

          <button
            onClick={handleCheckout}
            disabled={cart.length === 0 || loading || (paymentType === "cash" && cashReceived !== "" && cashNum < total)}
            style={{ background: "var(--primary)", color: "#fff", width: "100%", padding: "11px 0", fontSize: 14, fontWeight: 600, marginTop: 14, borderRadius: "var(--radius-sm)" }}
          >
            {loading ? "Processing…" : `Checkout  ${total.toLocaleString()} ks`}
          </button>
        </div>
      </div>
    </div>
  );
}

function Receipt({ receipt, onClose }) {
  const { order, items, subtotal, discountAmt, discountPct, totalDiscount, paymentType, cashReceived } = receipt;
  const total  = Number(order.total_amount);
  const change = cashReceived - total;
  return (
    <div className="page-enter" style={{
      maxWidth: 400, margin: "0 auto",
      background: "var(--surface)", borderRadius: "var(--radius-lg)",
      padding: 32, boxShadow: "var(--shadow-lg)",
      border: "1px solid var(--border)",
    }}>
      <div style={{ textAlign: "center", marginBottom: 24 }}>
        <div style={{
          display: "inline-block",
          background: "var(--success-bg)",
          color: "var(--success)",
          borderRadius: "50%",
          width: 52, height: 52, lineHeight: "52px",
          fontSize: 22, fontWeight: 700, marginBottom: 12,
        }}>✓</div>
        <h2 style={{ margin: "0 0 4px", fontSize: 18, fontWeight: 700, color: "var(--text)" }}>Sale Complete</h2>
        <p style={{ color: "var(--text-muted)", fontSize: 12 }}>Order #{order.id.slice(0, 8).toUpperCase()}</p>
      </div>

      <div style={{ marginBottom: 16 }}>
        {items.map(item => (
          <div key={item.product.id} style={{
            display: "flex", justifyContent: "space-between",
            padding: "6px 0", fontSize: 13, color: "var(--text-2)",
            borderBottom: "1px solid var(--border-2)",
          }}>
            <span>{item.product.name} × {item.qty}</span>
            <span style={{ fontWeight: 600, color: "var(--text)" }}>{(Number(item.product.price) * item.qty).toLocaleString()} ks</span>
          </div>
        ))}
      </div>

      {totalDiscount > 0 && (
        <div style={{ marginBottom: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--text-muted)", marginBottom: 4 }}>
            <span>Subtotal</span>
            <span>{subtotal.toLocaleString()} ks</span>
          </div>
          {discountPct > 0 && (
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--danger)", marginBottom: 2 }}>
              <span>Discount ({discountPct}%)</span>
              <span>− {Math.round(subtotal * discountPct / 100 * 100) / 100} ks</span>
            </div>
          )}
          {discountAmt > 0 && (
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--danger)", marginBottom: 2 }}>
              <span>Discount (fixed)</span>
              <span>− {discountAmt.toLocaleString()} ks</span>
            </div>
          )}
        </div>
      )}

      <div style={{
        display: "flex", justifyContent: "space-between",
        fontWeight: 700, fontSize: 18, color: "var(--text)",
        borderTop: "1px solid var(--border)", paddingTop: 12, marginBottom: 12,
      }}>
        <span>Total</span>
        <span style={{ color: "var(--primary)" }}>{total.toLocaleString()} ks</span>
      </div>

      {/* Payment info */}
      <div style={{
        background: paymentType === "banking" ? "var(--primary-light)" : "var(--surface-2)",
        border: `1px solid ${paymentType === "banking" ? "#bfdbfe" : "var(--border)"}`,
        borderRadius: "var(--radius-sm)", padding: "10px 14px", marginBottom: 20,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: paymentType === "cash" && cashReceived ? 6 : 0 }}>
          <span style={{ color: "var(--text-muted)", fontWeight: 500 }}>Payment</span>
          <span style={{ fontWeight: 700, color: paymentType === "banking" ? "var(--primary)" : "var(--text)", textTransform: "capitalize" }}>
            {paymentType === "banking" ? "Banking Transfer" : "Cash"}
          </span>
        </div>
        {paymentType === "cash" && cashReceived > 0 && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
              <span style={{ color: "var(--text-muted)" }}>Cash received</span>
              <span style={{ fontWeight: 600, color: "var(--text)" }}>{cashReceived.toLocaleString()} ks</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, borderTop: "1px solid var(--border-2)", paddingTop: 6 }}>
              <span style={{ fontWeight: 700, color: "var(--success)" }}>Change</span>
              <span style={{ fontWeight: 700, color: "var(--success)" }}>{change.toLocaleString()} ks</span>
            </div>
          </>
        )}
      </div>

      {/* Return barcode */}
      <div style={{
        textAlign: "center", padding: "16px 0",
        borderTop: "1px solid var(--border)",
      }}>
        <div style={{ fontSize: 10, color: "var(--text-light)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Return barcode
        </div>
        <Barcode
          value={order.receipt_code}
          format="CODE128"
          width={2} height={48} fontSize={12} margin={0}
          background="#fff" displayValue={false}
        />
        <div style={{ fontSize: 12, fontFamily: "monospace", letterSpacing: 2, color: "var(--text-2)", marginTop: 5, fontWeight: 600 }}>
          {order.receipt_code}
        </div>
      </div>

      <button onClick={onClose} style={{
        background: "var(--primary)", color: "#fff", width: "100%",
        padding: "11px 0", marginTop: 16, fontSize: 14, fontWeight: 600, borderRadius: "var(--radius-sm)",
      }}>
        New Sale
      </button>
    </div>
  );
}
