let loader;
export const loadRazorpay = () => {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  loader ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(window.Razorpay);
    s.onerror = () => { loader = null; reject(new Error('Could not load Razorpay Checkout. Check your connection or ad blocker.')); };
    document.body.appendChild(s);
  });
  return loader;
};

// Opens Razorpay Checkout for a subscription. Resolves with Razorpay's response, which the
// caller must send to the server for signature verification — it is never trusted on its own.
export const openSubscriptionCheckout = async (checkout) => {
  const Razorpay = await loadRazorpay();
  return new Promise((resolve, reject) => {
    const rzp = new Razorpay({
      key: checkout.keyId,
      subscription_id: checkout.razorpaySubscriptionId,
      name: 'WorkSpace Pro',
      description: `${checkout.planName} plan · ${checkout.billingCycle === 'YEARLY' ? 'yearly' : 'monthly'}`,
      prefill: checkout.prefill,
      theme: { color: '#1B2230' },
      handler: resolve,
      modal: { ondismiss: () => reject(Object.assign(new Error('Checkout closed before payment'), { dismissed: true })) },
    });
    rzp.on('payment.failed', (r) => reject(new Error(r?.error?.description || 'Payment failed')));
    rzp.open();
  });
};
