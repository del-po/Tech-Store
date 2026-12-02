// api/auth.js-დან ახდენს ავტორიზაციასთან დაკავშირებული ექვსი ფუნქციის იმპორტს, რათა ისინი გამოყენებულ იქნეს login.js-ში.

import {
  registerUser,
  loginUser,
  forgotUserPassword,
  resendEmailVerification,
  verifyEmail,
  resetPassword,
} from "../../api/auth.js";

// --------------------------------
// ღილაკებზე დაჭერისას გამოჩნდება არჩეული ფორმა, ხოლო დანარჩენები - დაიმალება.
// --------------------------------

const authViews = document.querySelectorAll("[data-auth-view]");
const bannerViews = document.querySelectorAll("[data-banner-view]");
const viewButtons = document.querySelectorAll("[data-show-view]");

function showView(viewName) {
  authViews.forEach((view) => {
    view.classList.toggle("is-active", view.dataset.authView === viewName);
  });

  bannerViews.forEach((view) => {
    view.classList.toggle("is-active", view.dataset.bannerView === viewName);
  });

  window.location.hash = viewName;
}

viewButtons.forEach((button) => {
  button.addEventListener("click", () => {
    showView(button.dataset.showView);
  });
});

// --------------------------------
// განსაზღვრავს ფორმების URL მისამართებს.
// --------------------------------

const urlParams = new URLSearchParams(window.location.search);
const resetToken = urlParams.get("token");
const requestedView = window.location.hash.replace("#", "");

if (resetToken) {
  showView("reset");
} else if (
  ["login", "register", "forgot", "verify", "reset"].includes(requestedView)
) {
  showView(requestedView);
} else {
  showView("login");
}

// --------------------------------
// HTML-ში პოულობს ავტორიზაციის ყველა ფორმას, შეყვანის ველსა და შესაბამის ღილაკს, რათა JavaScript-მა შეძლოს მათთან მუშაობა.
// --------------------------------

const loginForm = document.querySelector("[data-login-form]");
const registerForm = document.querySelector("[data-register-form]");
const forgotForm = document.querySelector("[data-forgot-form]");
const verifyForm = document.querySelector("[data-verify-form]");
const resetForm = document.querySelector("[data-reset-form]");

const loginEmailInput = document.querySelector("[data-login-email]");
const loginPasswordInput = document.querySelector("[data-login-password]");

const registerFirstNameInput = document.querySelector(
  "[data-register-first-name]",
);
const registerLastNameInput = document.querySelector(
  "[data-register-last-name]",
);
const registerEmailInput = document.querySelector("[data-register-email]");
const registerPasswordInput = document.querySelector(
  "[data-register-password]",
);

const forgotEmailInput = document.querySelector("[data-forgot-email]");
const verificationCodeInput = document.querySelector(
  "[data-verification-code]",
);
const resendCodeButton = document.querySelector("[data-resend-code]");

const resetPasswordInput = document.querySelector("[data-reset-password]");
const confirmPasswordInput = document.querySelector(
  "[data-reset-confirm-password]",
);
const strengthBar = document.querySelector("[data-password-strength-bar]");
const strengthText = document.querySelector("[data-password-strength-text]");

let verificationEmail = sessionStorage.getItem("verificationEmail") || "";

let pendingRegistration = null;

// --------------------------------
// მართავს ავტორიზაციის გვერდზე წარმატებისა და შეცდომის შეტყობინებებს.
// --------------------------------

function showMessage(message) {
  alert(message);
}

let authToastTimer;

function showAuthNotification(message, type = "error") {
  const toast = document.querySelector("[data-auth-error-toast]");
  const messageElement = document.querySelector("[data-auth-error-message]");
  const closeButton = document.querySelector("[data-auth-error-close]");
  const icon = toast?.querySelector(".auth-error-toast__icon");

  if (!toast || !messageElement) return;

  clearTimeout(authToastTimer);

  toast.dataset.type = type;
  toast.setAttribute("role", type === "success" ? "status" : "alert");
  messageElement.textContent = message;

  if (icon) {
    icon.innerHTML =
      type === "success"
        ? '<circle cx="12" cy="12" r="10"></circle><path d="m7 12 3 3 7-7"></path>'
        : '<circle cx="12" cy="12" r="10"></circle><path d="M15 9 9 15M9 9l6 6"></path>';
  }

  toast.hidden = false;

  const hideToast = () => {
    toast.hidden = true;
  };

  if (closeButton) {
    closeButton.onclick = hideToast;
  }

  authToastTimer = setTimeout(hideToast, 5000);
}

const authError = sessionStorage.getItem("stepTechAuthError");

if (authError) {
  sessionStorage.removeItem("stepTechAuthError");
  showAuthNotification(authError, "error");
}

function getBackendMessage(data, fallback) {
  if (typeof data === "string") {
    return data;
  }

  if (typeof data?.data === "string") {
    return data.data;
  }

  return data?.message || data?.detail || fallback;
}

// --------------------------------
// ფორმის გაგზავნა, განმეორებითი გაგზავნის თავიდან აცილება.
// --------------------------------

const pendingForms = new WeakSet();

async function submitForm(form, action) {
  if (pendingForms.has(form)) return;

  pendingForms.add(form);

  const buttons = [...form.querySelectorAll('button[type="submit"]')];
  const previousStates = buttons.map((button) => button.disabled);

  buttons.forEach((button) => {
    button.disabled = true;
  });

  form.setAttribute("aria-busy", "true");

  try {
    await action();
  } catch (error) {
    showAuthNotification(
      error?.message || "Something went wrong. Please try again.",
      "error",
    );
  } finally {
    pendingForms.delete(form);

    buttons.forEach((button, index) => {
      button.disabled = previousStates[index];
    });

    form.removeAttribute("aria-busy");
  }
}

// --------------------------------
// მომხმარებლის ავტორიზაცია.
// --------------------------------

loginForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  submitForm(loginForm, async () => {
    const email = loginEmailInput.value.trim();
    const password = loginPasswordInput.value;

    const data = await loginUser(email, password);

    const accessToken = data?.data?.accessToken;
    const refreshToken = data?.data?.refreshToken;

    if (
      typeof accessToken !== "string" ||
      !accessToken.trim() ||
      typeof refreshToken !== "string" ||
      !refreshToken.trim()
    ) {
      throw new Error("Login failed: the server did not return valid tokens.");
    }

    localStorage.setItem("accessToken", accessToken);
    localStorage.setItem("refreshToken", refreshToken);

    sessionStorage.setItem("stepTechLoginSuccess", "Login successful!");

    window.location.href = "/index.html";
  });
});

// --------------------------------
// მომხმარებლის რეგისტრაცია.
// --------------------------------

registerForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  submitForm(registerForm, async () => {
    const firstName = registerFirstNameInput.value.trim();
    const lastName = registerLastNameInput.value.trim();
    const email = registerEmailInput.value.trim();
    const password = registerPasswordInput.value;

    await registerUser(firstName, lastName, email, password);

    verificationEmail = email;

    pendingRegistration = { email, password };

    registerPasswordInput.value = "";
    sessionStorage.setItem("verificationEmail", email);

    showView("verify");

    showAuthNotification(
      "Registration successful! Please check your email to verify your account.",
      "success",
    );
  });
});

// --------------------------------
// პაროლის აღდგენა
// --------------------------------

forgotForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  submitForm(forgotForm, async () => {
    const email = forgotEmailInput.value.trim();

    await forgotUserPassword(email);

    showAuthNotification(
      "If the email exists, a reset link has been sent.",
      "success",
    );
  });
});

// --------------------------------
// ელ-ფოსტის ვერიფიკაცია.
// --------------------------------

verifyForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  submitForm(verifyForm, async () => {
    if (!verificationEmail) {
      throw new Error("Verification email is missing. Please register again.");
    }

    const code = verificationCodeInput.value.trim();
    const verifiedEmail = verificationEmail;

    const data = await verifyEmail(verifiedEmail, code);

    sessionStorage.removeItem("verificationEmail");
    verificationEmail = "";

    let tokens = data?.data ?? data;

    const registration = pendingRegistration;
    pendingRegistration = null;

    if (
      (!tokens?.accessToken || !tokens?.refreshToken) &&
      registration?.email === verifiedEmail
    ) {
      try {
        const loginResponse = await loginUser(
          verifiedEmail,
          registration.password,
        );

        tokens = loginResponse?.data ?? loginResponse;
      } catch (error) {
        console.warn("Email verified, but automatic login failed:", error);
      }
    }

    const accessToken = tokens?.accessToken;
    const refreshToken = tokens?.refreshToken;

    if (
      typeof accessToken === "string" &&
      accessToken.trim() &&
      typeof refreshToken === "string" &&
      refreshToken.trim()
    ) {
      localStorage.setItem("accessToken", accessToken);
      localStorage.setItem("refreshToken", refreshToken);

      sessionStorage.setItem(
        "stepTechLoginSuccess",
        "Email verified successfully!",
      );

      window.location.replace("/index.html");
      return;
    }

    showView("login");

    if (loginEmailInput) {
      loginEmailInput.value = verifiedEmail;
    }

    showAuthNotification(
      "Email verified successfully! Please sign in to continue.",
      "success",
    );
  });
});

// --------------------------------
// ვერიფიკაციის კოდის განმეორებითი გაგზავნა
// --------------------------------

resendCodeButton?.addEventListener("click", async () => {
  if (resendCodeButton.disabled) return;

  if (!verificationEmail) {
    showMessage("Verification email is missing. Please register again.");
    return;
  }

  resendCodeButton.disabled = true;

  try {
    const data = await resendEmailVerification(verificationEmail);

    showMessage(
      getBackendMessage(data, "Verification code has been sent again."),
    );
  } catch (error) {
    showMessage(error?.message || "Could not resend the verification code.");
  } finally {
    resendCodeButton.disabled = false;
  }
});

// --------------------------------
// პაროლის მოთხოვნები
// --------------------------------

function updatePasswordStrength() {
  if (!resetPasswordInput || !strengthBar || !strengthText) return;

  const password = resetPasswordInput.value;
  let strength = 0;

  if (password.length >= 8) strength += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) strength += 1;
  if (/\d/.test(password)) strength += 1;
  if (/[^A-Za-z0-9]/.test(password)) strength += 1;

  let width;
  let color;
  let label;

  if (strength <= 1) {
    width = "25%";
    color = "#ff3b30";
    label = "Weak";
  } else if (strength <= 3) {
    width = "65%";
    color = "#ff9500";
    label = "Medium";
  } else {
    width = "100%";
    color = "#1db954";
    label = "Strong";
  }

  strengthBar.style.width = width;
  strengthBar.style.backgroundColor = color;
  strengthText.textContent = label;
  strengthText.style.color = color;
}

resetPasswordInput?.addEventListener("input", updatePasswordStrength);

// --------------------------------
// პაროლის გამოჩენა / დამალვა
// --------------------------------

document.querySelectorAll("[data-password-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const input =
      button.dataset.passwordToggle === "reset"
        ? resetPasswordInput
        : confirmPasswordInput;

    if (!input) return;

    const willShow = input.type === "password";

    input.type = willShow ? "text" : "password";

    button.setAttribute(
      "aria-label",
      willShow ? "Hide password" : "Show password",
    );
  });
});

// --------------------------------
// პაროლის შეცვლა
// --------------------------------

resetForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  submitForm(resetForm, async () => {
    if (!resetPasswordInput || !confirmPasswordInput) return;

    const password = resetPasswordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    const isValidPassword =
      password.length >= 8 &&
      /[A-Z]/.test(password) &&
      /[a-z]/.test(password) &&
      /\d/.test(password) &&
      /[^A-Za-z0-9]/.test(password);

    if (!isValidPassword) {
      throw new Error(
        "Password must be at least 8 characters and contain an uppercase letter, lowercase letter, number and special character.",
      );
    }

    if (password !== confirmPassword) {
      throw new Error("Passwords do not match.");
    }

    if (!resetToken) {
      throw new Error("Password reset token is missing.");
    }

    const data = await resetPassword(resetToken, password);

    window.history.replaceState({}, "", `${window.location.pathname}#login`);

    showView("login");

    showMessage(getBackendMessage(data, "Password reset successfully."));
  });
});
