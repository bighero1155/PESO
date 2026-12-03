// ─────────────────────────────────────────────────────────────────────────────
// PESO Capiz mail relay: OTP email, referral/confirmation email, Turnstile,
// employer Drive-link check, employer review email, applicant status email,
// general HTML email from Laravel (Job Fair / LRA / SRA confirmations, CDSP, Contact Us).
// Called ONLY by Laravel. Every request must carry a valid HMAC signature.
// Script Properties required: RELAY_SECRET (32+ chars), TURNSTILE_SECRET_KEY
// After adding drive_check: run authorizeDrive() once, then deploy a NEW VERSION.
// After any change: Deploy → Manage deployments → Edit → Version: New version → Deploy
// (keep the SAME deployment so the /exec URL in RELAY_URL does not change).
// ─────────────────────────────────────────────────────────────────────────────

var TZ                 = "Asia/Manila";
var MAX_BODY_CHARS     = 40000;
var MAX_SKEW_MS        = 5 * 60 * 1000;   // requests older than 5 min are refused
var NONCE_TTL_SECONDS  = 600;             // each nonce works once
var DAILY_SEND_CAP     = 80;              // hard cap on emails per day
var OTP_RESERVE        = 20;              // non-OTP emails stop when quota gets this low
var MAX_POSITIONS      = 60;
var MAX_HTML_CHARS     = 30000;           // body size limit for html_email

var EMAIL_RE = /^[^\s@,<>"';]+@[^\s@,<>"';]+\.[^\s@,<>"';]+$/;
var TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// ── Entry point ──────────────────────────────────────────────────────────────
// Body: { timestamp, nonce, signature, payload }
//   payload   = JSON string, e.g. {"type":"otp","to":"a@b.com","code":"123456"}
//   signature = hex HMAC-SHA256(RELAY_SECRET, timestamp + "." + nonce + "." + payload)
//   timestamp = Unix seconds

function doPost(e) {
  try {
    var raw = (e && e.postData && typeof e.postData.contents === "string") ? e.postData.contents : "";
    if (!raw || raw.length > MAX_BODY_CHARS) return out_({ success: false, error: "Invalid request." });

    var body;
    try { body = JSON.parse(raw); } catch (err) { return out_({ success: false, error: "Invalid request." }); }

    if (!authenticate_(body)) {
      console.log("[Relay] Rejected: bad signature, stale timestamp or reused nonce.");
      return out_({ success: false, error: "Unauthorized." });
    }

    var req;
    try { req = JSON.parse(body.payload); } catch (err) { return out_({ success: false, error: "Invalid request." }); }
    if (!req || typeof req !== "object" || Array.isArray(req)) return out_({ success: false, error: "Invalid request." });

    switch (req.type) {
      case "otp":              return out_(handleOtp_(req));
      case "referral":         return out_(handleReferral_(req));
      case "confirmation":     return out_(handleConfirmation_(req));
      case "turnstile":        return out_(handleTurnstile_(req));
      case "drive_check":      return out_(handleDriveCheck_(req));
      case "employer_review":  return out_(handleEmployerReview_(req));
      case "applicant_status": return out_(handleApplicantStatus_(req));
      case "html_email":       return out_(handleHtmlEmail_(req));
      default:                 return out_({ success: false, error: "Unknown request type." });
    }
  } catch (err) {
    if (err && err.userFacing) {
      console.log("[Relay] Rejected: " + err.message);
      return out_({ success: false, error: err.message });
    }
    console.log("[Relay] ERROR: " + (err && err.message) + " | " + (err && err.stack));
    return out_({ success: false, error: "Something went wrong." });
  }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ── Authentication: signature + timestamp + one-time nonce ───────────────────

function authenticate_(b) {
  var secret = PropertiesService.getScriptProperties().getProperty("RELAY_SECRET");
  if (!secret || secret.length < 32) {
    console.log("[Relay] RELAY_SECRET is missing or shorter than 32 characters.");
    return false;
  }
  if (!b || typeof b.payload !== "string" || typeof b.signature !== "string") return false;
  if (typeof b.nonce !== "string" || !/^[A-Za-z0-9_-]{16,100}$/.test(b.nonce)) return false;

  var ts = Number(b.timestamp);
  if (!isFinite(ts) || Math.abs(Date.now() - ts * 1000) > MAX_SKEW_MS) return false;

  var message  = String(b.timestamp) + "." + b.nonce + "." + b.payload;
  var expected = toHex_(Utilities.computeHmacSha256Signature(message, secret));
  if (!constantTimeEquals_(expected, b.signature.toLowerCase())) return false;

  // Replay protection: a captured request can't be sent twice.
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var cache = CacheService.getScriptCache();
    var key   = "relay_nonce_" + b.nonce;
    if (cache.get(key)) return false;
    cache.put(key, "1", NONCE_TTL_SECONDS);
  } finally {
    lock.releaseLock();
  }
  return true;
}

function toHex_(bytes) {
  return bytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
}

function constantTimeEquals_(a, b) {
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  var len  = Math.max(a.length, b.length);
  for (var i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

// ── Input helpers ────────────────────────────────────────────────────────────

function userError_(message) {
  var err = new Error(message);
  err.userFacing = true;
  return err;
}

function clean_(v) {
  if (typeof v === "number" && isFinite(v)) v = String(v);
  if (typeof v !== "string") return "";
  return v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function str_(v, label, max, required) {
  var s = clean_(v);
  if (required && !s) throw userError_(label + " is required.");
  if (s.length > max) throw userError_(label + " is too long.");
  return s;
}

function email_(v, label) {
  var s = str_(v, label, 254, true);
  if (!EMAIL_RE.test(s)) throw userError_(label + " is not a valid email address.");
  return s;
}

function esc_(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function isDriveLink_(s) {
  s = String(s == null ? "" : s);
  if (!/^https:\/\/(drive|docs)\.google\.com\/[^\s"'<>]*$/i.test(s)) return false;
  return /\/d\/[a-zA-Z0-9_-]{10,}/.test(s) ||
         /\/folders\/[a-zA-Z0-9_-]{10,}/.test(s) ||
         /[?&]id=[a-zA-Z0-9_-]{10,}/.test(s);
}

function readApplicant_(a) {
  if (!a || typeof a !== "object") throw userError_("Applicant details are required.");
  var resume = str_(a.resumeLink, "Resume link", 500, false);
  if (resume && !isDriveLink_(resume)) throw userError_("Resume link must be a valid Google Drive link.");
  return {
    fullName:            str_(a.fullName, "Name", 200, true),
    email:               email_(a.email, "Applicant email"),
    contact:             str_(a.contact, "Contact number", 20, true),
    address:             str_(a.address, "Address", 300, true),
    preferredOccupation: str_(a.preferredOccupation, "Preferred occupation", 100, false),
    educationLabel:      str_(a.educationLabel, "Education", 60, false),
    resumeLink:          resume,
  };
}

function readPositions_(list) {
  if (!Array.isArray(list) || list.length === 0) throw userError_("At least one position is required.");
  if (list.length > MAX_POSITIONS) throw userError_("Too many positions.");
  return list.map(function(p) {
    return {
      company:  str_(p && p.company,  "Company",  150, true),
      position: str_(p && p.position, "Position", 150, true),
    };
  });
}

// ── Daily cap + Gmail quota guard ────────────────────────────────────────────
// OTP codes may use the last of the quota. Every other email stops earlier,
// so people can still verify their email.

function reserveSend_(isOtp) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var props = PropertiesService.getScriptProperties();
    var today = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd");
    var key   = "sends_" + today;

    // Drop counters from earlier days.
    props.getKeys().forEach(function(k) {
      if (k.indexOf("sends_") === 0 && k !== key) props.deleteProperty(k);
    });

    var count = Number(props.getProperty(key) || 0);
    if (count >= DAILY_SEND_CAP) throw userError_("Daily email limit reached. Please try again tomorrow.");

    var remaining = MailApp.getRemainingDailyQuota();
    if (remaining <= 0 || (!isOtp && remaining <= OTP_RESERVE)) {
      throw userError_("Email quota is low. Please try again later.");
    }

    props.setProperty(key, String(count + 1));
  } finally {
    lock.releaseLock();
  }
}

function send_(to, subject, html, isOtp, replyTo) {
  reserveSend_(isOtp);
  var options = {
    to: to,
    subject: subject,
    body: "Please open this email in an HTML-capable mail app.",
    htmlBody: html,
    name: "PESO Capiz"
  };
  if (replyTo) options.replyTo = replyTo;
  MailApp.sendEmail(options);
}

// ── OTP email ────────────────────────────────────────────────────────────────
// payload: { type:"otp", to, code (6 digits), formLabel? }

function handleOtp_(req) {
  var to        = email_(req.to, "Email");
  var code      = clean_(req.code);
  var formLabel = clean_(req.formLabel || "PESO Capiz").substring(0, 80) || "PESO Capiz";
  if (!/^\d{6}$/.test(code)) throw userError_("Invalid code.");

  send_(
    to,
    "Your PESO Capiz Verification Code",
    '<div style="font-family: Arial, sans-serif; max-width: 480px; color: #222;">' +
      "<p>Mabuhay!</p>" +
      "<p>Here is your verification code for <strong>" + esc_(formLabel) + "</strong>:</p>" +
      '<p style="font-size: 28px; font-weight: 700; letter-spacing: 6px; margin: 20px 0;">' + esc_(code) + "</p>" +
      "<p>This code expires in 5 minutes. If you didn't request this, you can safely ignore this email.</p>" +
      "<p>Thank you.<br><strong>PESO Capiz</strong></p>" +
    "</div>",
    true
  );
  console.log("[Relay] OTP email sent.");
  return { success: true };
}

// ── Employer referral email ──────────────────────────────────────────────────
// payload: { type:"referral", to, applicant:{...}, positions:[{company,position}] }

function handleReferral_(req) {
  var to        = email_(req.to, "Employer email");
  var a         = readApplicant_(req.applicant);
  var positions = readPositions_(req.positions);

  var resumeHtml = a.resumeLink
    ? '<a href="' + esc_(a.resumeLink) + '">' + esc_(a.resumeLink) + "</a>"
    : "No resume provided";

  var positionList = positions.map(function(p) {
    return "<li><strong>" + esc_(p.position) + "</strong> (" + esc_(p.company) + ")</li>";
  }).join("");
  var subjectPositions = positions.map(function(p) { return p.position; }).join(", ");

  send_(
    to,
    ("New Job Application – " + subjectPositions).substring(0, 200),
    '<div style="font-family: Arial, sans-serif;">' +
      "<p>Mabuhay!</p>" +
      "<p>Dear Ma’am/Sir,</p>" +
      "<p>Good day!</p>" +
      "<p>A new applicant has submitted an application through the PESO Capiz Online Job Matching System and has been matched with your available vacancy for the following position(s):</p>" +
      "<ul>" + positionList + "</ul>" +
      "<p><strong>Applicant Details:</strong></p>" +
      "<ul>" +
        "<li><strong>Name:</strong> "                         + esc_(a.fullName)            + "</li>" +
        "<li><strong>Email:</strong> "                        + esc_(a.email)               + "</li>" +
        "<li><strong>Contact:</strong> "                      + esc_(a.contact)             + "</li>" +
        "<li><strong>Address:</strong> "                      + esc_(a.address)             + "</li>" +
        "<li><strong>Preferred Occupation:</strong> "         + esc_(a.preferredOccupation) + "</li>" +
        "<li><strong>Highest Education Attainment:</strong> " + esc_(a.educationLabel)      + "</li>" +
        "<li><strong>Resume:</strong> "                       + resumeHtml                  + "</li>" +
      "</ul>" +
      "<p>Kindly review the applicant's qualifications and contact the applicant directly should you wish to proceed with further assessment or interview.</p>" +
      "<p>Thank you for your continued partnership in providing full, decent and gainful employment opportunities to Capisnon job seekers.</p>" +
      "<p>Sincerely,</p>" +
      "<p>PESO Capiz</p>" +
    "</div>",
    false
  );
  console.log("[Relay] Referral email sent.");
  return { success: true };
}

// ── Applicant confirmation email ─────────────────────────────────────────────
// payload: { type:"confirmation", to, applicant:{...}, positions:[{company,position}] }

function handleConfirmation_(req) {
  var to        = email_(req.to, "Email");
  var a         = readApplicant_(req.applicant);
  var positions = readPositions_(req.positions);

  var resumeHtml = a.resumeLink
    ? '<a href="' + esc_(a.resumeLink) + '">' + esc_(a.resumeLink) + "</a>"
    : "No resume provided";

  var rows = positions.map(function(p) {
    return "<li><strong>" + esc_(p.position) + "</strong> at " + esc_(p.company) + "</li>";
  }).join("");

  send_(
    to,
    "Application Received – " + positions.length + " Position(s) via PESO Capiz",
    '<div style="font-family: Arial, sans-serif;">' +
      "<h2>Mabuhay!</h2>" +
      "<p>Dear " + esc_(a.fullName) + ",</p>" +
      "<p>Thank you for submitting your application through the PESO Capiz Online Job Matching System.</p>" +
      "<p>We are pleased to inform you that we have successfully received your application for the following position(s):</p>" +
      "<ul>" + rows + "</ul>" +
      "<p><strong>Your Details:</strong></p>" +
      "<ul>" +
        "<li><strong>Email:</strong> "          + esc_(a.email)   + "</li>" +
        "<li><strong>Contact Number:</strong> " + esc_(a.contact) + "</li>" +
        "<li><strong>Address:</strong> "        + esc_(a.address) + "</li>" +
        "<li><strong>Resume:</strong> "         + resumeHtml      + "</li>" +
      "</ul>" +
      "<p>Your application has been forwarded to the respective employer(s) for review. " +
      "Please wait for further communication, as the employer may contact you via email or your provided contact number. Kindly ensure your lines are open and your email is regularly checked.</p>" +
      "<p>For inquiries, visit our Facebook Page " +
      '<a href="https://www.facebook.com/PESOCapiz">PESOCapiz</a>.</p>' +
      "<p>Regards,</p>" +
      "<p>PESO Capiz</p>" +
    "</div>",
    false
  );
  console.log("[Relay] Confirmation email sent.");
  return { success: true };
}

// ── Employer document check ──────────────────────────────────────────────────
// payload: { type:"drive_check", fileId }  →  { success, name, mimeType, size }
// Only files shared as "Anyone with the link" are accepted, and never a file owned by
// PESO's own account, so nobody can point at PESO's private or public files.
// Error texts here are safe to show to the employer (Drive's own messages are only logged).

function handleDriveCheck_(req) {
  var fileId = clean_(req.fileId);
  if (!/^[A-Za-z0-9_-]{10,}$/.test(fileId)) throw userError_("That doesn't look like a Google Drive file link.");

  var file;
  try {
    file = DriveApp.getFileById(fileId);
  } catch (err) {
    console.log("[Relay] Drive getFileById failed for " + fileId + ": " + err.message);
    throw userError_("PESO Capiz can't open that link. Check that the file exists and is shared with \"Anyone with the link\".");
  }

  var access = file.getSharingAccess();
  if (access !== DriveApp.Access.ANYONE_WITH_LINK && access !== DriveApp.Access.ANYONE) {
    throw userError_("That file isn't shared. Set sharing to \"Anyone with the link\" (Viewer) and try again.");
  }

  try {
    var owner = file.getOwner();
    if (owner && owner.getEmail() && owner.getEmail().toLowerCase() === String(Session.getEffectiveUser().getEmail()).toLowerCase()) {
      throw userError_("That file can't be used. Please share your own file.");
    }
  } catch (err) {
    if (err && err.userFacing) throw err;
    // the owner can be hidden for files in shared drives: that is fine
  }

  return {
    success:  true,
    fileId:   fileId,
    name:     clean_(file.getName()).substring(0, 100) || "document",
    mimeType: String(file.getMimeType() || "").substring(0, 100),
    size:     Number(file.getSize()) || 0,
  };
}

/** Run this ONCE from the editor so Apps Script asks for the Drive permission, then deploy a new version. */
function authorizeDrive() {
  Logger.log("Drive access OK. Root folder: " + DriveApp.getRootFolder().getName());
}

// ── Employer account review email ────────────────────────────────────────────
// payload: { type:"employer_review", to, name, decision:"approved"|"rejected", note? }

function handleEmployerReview_(req) {
  var to       = email_(req.to, "Employer email");
  var name     = str_(req.name, "Name", 200, false) || "Employer";
  var decision = clean_(req.decision);
  var note     = str_(req.note, "Note", 300, false);

  if (decision === "approved") {
    send_(
      to,
      "Your PESO Capiz Employer Account Has Been Approved",
      '<div style="font-family: Arial, sans-serif; max-width: 520px; color: #222;">' +
        "<p>Mabuhay, " + esc_(name) + "!</p>" +
        "<p>Good news: PESO Capiz has reviewed your documents and your employer account has been <strong>approved</strong>.</p>" +
        "<p>You can now sign in to the Employer Dashboard to add your company, post positions and review applicants.</p>" +
        "<p>Thank you for your partnership.<br><strong>PESO Capiz</strong></p>" +
      "</div>",
      false
    );
    return { success: true };
  }

  if (decision === "rejected") {
    send_(
      to,
      "Update on Your PESO Capiz Employer Account",
      '<div style="font-family: Arial, sans-serif; max-width: 520px; color: #222;">' +
        "<p>Mabuhay, " + esc_(name) + ".</p>" +
        "<p>PESO Capiz reviewed your employer account but could not approve it yet.</p>" +
        (note ? "<p><strong>Reason:</strong> " + esc_(note) + "</p>" : "") +
        "<p>You may sign in and add new documents to be reviewed again.</p>" +
        "<p>Thank you.<br><strong>PESO Capiz</strong></p>" +
      "</div>",
      false
    );
    return { success: true };
  }

  throw userError_("Invalid decision.");
}

// ── Applicant status email (from the employer dashboard) ─────────────────────
// payload: { type:"applicant_status", to, fullName, company, position, status }
// The employer's private note is never part of this payload.

function handleApplicantStatus_(req) {
  var to       = email_(req.to, "Applicant email");
  var fullName = str_(req.fullName, "Name", 120, true);
  var company  = str_(req.company, "Company", 160, true);
  var position = str_(req.position, "Position", 160, true);
  var status   = clean_(req.status);

  var lines = {
    "Interview":    "The employer would like to interview you for this position. Please keep your phone and email available, as they may contact you directly.",
    "Hired":        "Congratulations! The employer has marked you as hired for this position. Please follow the employer's instructions for your next steps.",
    "Not selected": "The employer has decided not to move forward with your application for this position. Thank you for your interest. You may apply for other open positions at any time."
  };
  if (!lines.hasOwnProperty(status)) throw userError_("Invalid status.");

  send_(
    to,
    "PESO Capiz: update on your application at " + company,
    '<div style="font-family: Arial, sans-serif; max-width: 520px; color: #222;">' +
      "<p>Hello " + esc_(fullName) + ",</p>" +
      "<p>This is an update on your application for <strong>" + esc_(position) + "</strong> at <strong>" + esc_(company) + "</strong>.</p>" +
      "<p><strong>Status: " + esc_(status) + "</strong><br>" + esc_(lines[status]) + "</p>" +
      "<p>PESO Capiz, Roxas City<br><small>This is an automated message. Please do not reply.</small></p>" +
    "</div>",
    false
  );
  return { success: true };
}

// ── General HTML email from Laravel ──────────────────────────────────────────
// payload: { type:"html_email", to, subject, html, replyTo? }
// Used by Laravel's "relay" mail driver (MAIL_MAILER=relay) for the emails Laravel builds
// itself: Job Fair / LRA / SRA confirmations, CDSP notices, Contact Us replies.
// Only Laravel can call this (HMAC-signed request). Same daily cap as every other email,
// and it stops before the OTP reserve so people can still verify their email.

function handleHtmlEmail_(req) {
  var to      = email_(req.to, "Email");
  var subject = str_(req.subject, "Subject", 200, true);
  var html    = typeof req.html === "string" ? req.html : "";
  if (!html) throw userError_("Email body is required.");
  if (html.length > MAX_HTML_CHARS) throw userError_("Email body is too long.");

  // Optional: lets PESO staff reply straight to the sender (Contact Us).
  var replyTo = clean_(req.replyTo);
  if (replyTo && !EMAIL_RE.test(replyTo)) replyTo = "";

  send_(to, subject, html, false, replyTo);
  console.log("[Relay] HTML email sent.");
  return { success: true };
}

// ── Cloudflare Turnstile ─────────────────────────────────────────────────────
// payload: { type:"turnstile", token, ip? }   →   { success: true|false }

function handleTurnstile_(req) {
  var token = str_(req.token, "Token", 2048, false);
  var ip    = clean_(req.ip).substring(0, 45);
  if (!token) return { success: false, error: "Security check failed. Please refresh the page and try again." };

  var secret = PropertiesService.getScriptProperties().getProperty("TURNSTILE_SECRET_KEY");
  if (!secret) {
    console.log("[Relay] TURNSTILE_SECRET_KEY script property is not set.");
    return { success: false, error: "Security check failed. Please try again later." };
  }

  var payload = { secret: secret, response: token };
  if (ip) payload.remoteip = ip;

  try {
    var res = UrlFetchApp.fetch(TURNSTILE_VERIFY_URL, {
      method: "post",
      payload: payload,
      muteHttpExceptions: true,
    });
    var result = JSON.parse(res.getContentText());
    if (result.success !== true) {
      console.log("[Relay] Turnstile failed: " + JSON.stringify(result["error-codes"] || []));
      return { success: false, error: "Security check failed. Please refresh the page and try again." };
    }
    return { success: true };
  } catch (err) {
    console.log("[Relay] Turnstile error: " + err.message);
    return { success: false, error: "Security check failed. Please try again later." };
  }
}

// ── Manual check (run from the editor; sends nothing) ────────────────────────

function testStatus() {
  var props = PropertiesService.getScriptProperties();
  var key   = "sends_" + Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd");
  var secret = props.getProperty("RELAY_SECRET");
  Logger.log("RELAY_SECRET: " + (secret && secret.length >= 32 ? "OK (length " + secret.length + ")" : "MISSING or too short"));
  Logger.log("TURNSTILE_SECRET_KEY: " + (props.getProperty("TURNSTILE_SECRET_KEY") ? "OK" : "MISSING"));
  Logger.log("Sent today: " + (props.getProperty(key) || 0) + " / " + DAILY_SEND_CAP);
  Logger.log("Gmail quota remaining: " + MailApp.getRemainingDailyQuota());
}
