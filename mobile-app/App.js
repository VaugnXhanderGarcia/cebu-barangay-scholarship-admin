import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  Modal,
  Alert,
  ActivityIndicator,
  StyleSheet,
  Platform,
  StatusBar,
  Keyboard,
  KeyboardAvoidingView,
  useWindowDimensions,
} from 'react-native';
import {
  subscribeAuth,
  signUpWithEmail,
  signInWithEmail,
  deleteCurrentAuthUser,
  signOutUser,
  dbGet,
  dbSet,
  dbPush,
  dbUpdate,
  dbRemove,
  dbOnValue,
} from './firebaseConfig';

const STATUS_META = {
  pending: { label: 'Pending Review', bg: '#FEF3C7', text: '#92400E', step: 1 },
  for_interview: { label: 'For Interview', bg: '#DBEAFE', text: '#1E40AF', step: 2 },
  approved: { label: 'Approved', bg: '#D1FAE5', text: '#065F46', step: 3 },
  needs_revision: { label: 'Needs Revision', bg: '#FEE2E2', text: '#991B1B', step: 2 },
};

const TAB_KEYS = ['home', 'applications', 'profile'];

const GENDER_OPTIONS = ['Male', 'Female'];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

/* ---------------- FORMAL SYSTEM ERROR CLASSIFIERS ---------------- */
function getSignUpErrorAlert(err, emailStr) {
  const raw = String(err?.message || '');
  const lower = raw.toLowerCase();

  if (lower.includes('already registered') || lower.includes('email_exists')) {
    return {
      title: 'Email Address Already Registered',
      message: `The email address "${emailStr}" is already linked to an existing student account in the Cebu Barangay Scholarship Registry. Please return to the Sign-In screen to access your account, or register using a different email address.`,
    };
  }

  if (lower.includes('valid email') || lower.includes('invalid_email')) {
    return {
      title: 'Invalid Email Format',
      message: `The email address "${emailStr}" is not formatted properly. Please check for typographical errors and enter a valid email address.`,
    };
  }

  if (lower.includes('6 characters') || lower.includes('weak_password')) {
    return {
      title: 'Password Security Requirement',
      message:
        'For your account protection, please choose a password containing at least 6 characters.',
    };
  }

  if (lower.includes('too many') || lower.includes('too_many_attempts')) {
    return {
      title: 'Temporary Registration Pause',
      message:
        'Registration requests from this device have been temporarily paused due to repeated attempts. Please wait a few minutes before trying again.',
    };
  }

  if (
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('timeout')
  ) {
    return {
      title: 'Network Connection Error',
      message:
        'Unable to connect to the Cebu Barangay Scholarship Registry servers. Please verify your mobile data or Wi-Fi connection and try again.',
    };
  }

  return {
    title: 'Account Registration Notice',
    message: `We could not complete your student account registration at this time (${raw || 'Unexpected service interruption'}). Please try again shortly.`,
  };
}

function getSignInErrorAlert(err, emailStr) {
  const raw = String(err?.message || '');
  const lower = raw.toLowerCase();

  if (lower.includes('no account found') || lower.includes('email_not_found')) {
    return {
      title: 'Student Account Not Found',
      message: `No student account is registered under "${emailStr}" in the Cebu Barangay Scholarship Registry. Please check your email spelling or tap "New Student Applicant? Register Here" below.`,
    };
  }

  if (
    lower.includes('incorrect password') ||
    lower.includes('invalid email or password') ||
    lower.includes('invalid_password') ||
    lower.includes('invalid_login_credentials')
  ) {
    return {
      title: 'Authentication Failed',
      message:
        'The email address or password you entered does not match our official student registry records. Please verify your credentials and try again.',
    };
  }

  if (lower.includes('valid email') || lower.includes('invalid_email')) {
    return {
      title: 'Invalid Email Format',
      message: `The email address "${emailStr}" is not properly formatted. Please enter a valid email address.`,
    };
  }

  if (lower.includes('too many') || lower.includes('too_many_attempts')) {
    return {
      title: 'Temporary Sign-In Restriction',
      message:
        'Access to this account has been temporarily paused due to multiple unsuccessful sign-in attempts. Please wait a few minutes before trying again.',
    };
  }

  if (
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('timeout')
  ) {
    return {
      title: 'Network Connection Error',
      message:
        'Unable to reach the Cebu Barangay Scholarship Registry. Please check your internet connection and try again.',
    };
  }

  return {
    title: 'Portal Sign-In Notice',
    message: `Unable to sign in to your student account (${raw || 'Verification error'}). Please verify your credentials and try again.`,
  };
}

function getVerificationErrorTitle(checkKey) {
  const titles = {
    single_grant: 'One-Scholarship Fair Policy Restriction',
    personal: 'Incomplete Personal Registry Details',
    academic: 'School ID & University Verification Required',
    residency: 'Barangay Residency Ineligible',
    requirements: 'Incomplete Document Checklist',
    availability: 'Scholarship Grant Unavailable',
  };
  return titles[checkKey] || 'Eligibility Verification Failed';
}

/* ---------------- KEYBOARD HEIGHT HOOK ---------------- */
function useKeyboardHeight() {
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e?.endCoordinates?.height || 280);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return keyboardHeight;
}

/* ---------------- IDENTITY & VALIDATION HELPERS ---------------- */
function normalizeSchoolId(schoolId) {
  return String(schoolId || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function buildIdentityKey(lastName, firstName, birthdate) {
  const cleanLast = String(lastName || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const cleanFirst = String(firstName || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const cleanBirth = String(birthdate || '').trim();
  return `${cleanLast}_${cleanFirst}_${cleanBirth}`;
}

function formatFullName(firstName, middleInitial, lastName) {
  const f = String(firstName || '').trim();
  const miRaw = String(middleInitial || '').trim().replace(/\.+$/, '');
  const l = String(lastName || '').trim();
  return miRaw ? `${f} ${miRaw}. ${l}` : `${f} ${l}`;
}

function getInitials(firstName, lastName, fallbackEmail) {
  const f = String(firstName || '').trim();
  const l = String(lastName || '').trim();
  if (f && l) return (f[0] + l[0]).toUpperCase();
  if (f) return f.slice(0, 2).toUpperCase();
  return String(fallbackEmail || 'ST').slice(0, 2).toUpperCase();
}

function formatRefCode(id) {
  const clean = String(id || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return clean ? `CEB-${clean.slice(-6)}` : 'CEB-PENDING';
}

function calculateAgeFromBirthdate(birthdateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthdateStr)) return null;
  const [y, m, d] = birthdateStr.split('-').map(Number);
  const dob = new Date(y, m - 1, d);
  if (
    dob.getFullYear() !== y ||
    dob.getMonth() !== m - 1 ||
    dob.getDate() !== d
  ) {
    return null;
  }
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() - (m - 1);
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age--;
  }
  return age >= 0 && age <= 120 ? age : null;
}

function getDeadlineStatus(deadlineStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadlineStr || '')) {
    return { label: deadlineStr || 'TBA', urgent: false, expired: false };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = deadlineStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const diffDays = Math.ceil((target - today) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return { label: `Ended ${deadlineStr}`, urgent: false, expired: true };
  if (diffDays === 0) return { label: 'Closes Today', urgent: true, expired: false };
  if (diffDays <= 7) return { label: `${diffDays}d left (${deadlineStr})`, urgent: true, expired: false };
  return { label: deadlineStr, urgent: false, expired: false };
}

/* ---------------- BIRTHDATE CALENDAR PICKER MODAL ---------------- */
function BirthdateCalendarModal({ visible, value, onSelect, onClose }) {
  const today = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return now;
  }, []);

  const currentYear = today.getFullYear();
  const maxAllowedYear = currentYear - 14;
  const minAllowedYear = currentYear - 70;

  const yearOptions = useMemo(() => {
    const list = [];
    for (let y = maxAllowedYear; y >= minAllowedYear; y--) {
      list.push(y);
    }
    return list;
  }, [maxAllowedYear, minAllowedYear]);

  const [viewYear, setViewYear] = useState(2005);
  const [viewMonth, setViewMonth] = useState(0);
  const [pickerMode, setPickerMode] = useState('calendar');

  useEffect(() => {
    if (!visible) return;
    setPickerMode('calendar');
    if (/^\d{4}-\d{2}-\d{2}$/.test(value || '')) {
      const [y, m] = value.split('-').map(Number);
      setViewYear(y);
      setViewMonth(m - 1);
    } else {
      setViewYear(Math.min(2005, maxAllowedYear));
      setViewMonth(0);
    }
  }, [visible, value, maxAllowedYear]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(day);
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      if (viewYear > minAllowedYear) {
        setViewYear((y) => y - 1);
        setViewMonth(11);
      }
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      if (viewYear < maxAllowedYear) {
        setViewYear((y) => y + 1);
        setViewMonth(0);
      }
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handlePickDay = (day) => {
    const formatted = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
    onSelect(formatted);
    onClose();
  };

  const formattedHeaderValue = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) {
      return 'Tap your birth year, month, and day';
    }
    const [y, m, d] = value.split('-').map(Number);
    return `${MONTH_NAMES[m - 1]} ${d}, ${y} (${value})`;
  }, [value]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.calendarBackdrop}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.calendarCard}
          onPress={() => {}}
        >
          <View style={styles.calendarHeader}>
            <Text style={styles.calendarHeaderTitle}>Select Birthdate</Text>
            <Text style={styles.calendarHeaderSub}>{formattedHeaderValue}</Text>
          </View>

          <View style={styles.calendarNavRow}>
            <TouchableOpacity
              style={styles.calendarArrowBtn}
              onPress={goPrevMonth}
              disabled={pickerMode !== 'calendar'}
            >
              <Text
                style={[
                  styles.calendarArrowText,
                  pickerMode !== 'calendar' && { opacity: 0.3 },
                ]}
              >
                ‹
              </Text>
            </TouchableOpacity>

            <View style={styles.calendarPillsRow}>
              <TouchableOpacity
                style={[
                  styles.calendarSelectorPill,
                  pickerMode === 'month' && styles.calendarSelectorPillActive,
                ]}
                onPress={() =>
                  setPickerMode((prev) => (prev === 'month' ? 'calendar' : 'month'))
                }
              >
                <Text
                  style={[
                    styles.calendarSelectorPillText,
                    pickerMode === 'month' &&
                      styles.calendarSelectorPillTextActive,
                  ]}
                >
                  {MONTH_NAMES[viewMonth]} ▾
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.calendarSelectorPill,
                  pickerMode === 'year' && styles.calendarSelectorPillActive,
                ]}
                onPress={() =>
                  setPickerMode((prev) => (prev === 'year' ? 'calendar' : 'year'))
                }
              >
                <Text
                  style={[
                    styles.calendarSelectorPillText,
                    pickerMode === 'year' &&
                      styles.calendarSelectorPillTextActive,
                  ]}
                >
                  {viewYear} ▾
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.calendarArrowBtn}
              onPress={goNextMonth}
              disabled={pickerMode !== 'calendar'}
            >
              <Text
                style={[
                  styles.calendarArrowText,
                  pickerMode !== 'calendar' && { opacity: 0.3 },
                ]}
              >
                ›
              </Text>
            </TouchableOpacity>
          </View>

          {pickerMode === 'month' && (
            <View style={styles.calendarSubGrid}>
              {MONTH_SHORT.map((mLabel, idx) => {
                const isSelected = idx === viewMonth;
                return (
                  <TouchableOpacity
                    key={mLabel}
                    style={[
                      styles.calendarGridChip,
                      isSelected && styles.calendarGridChipSelected,
                    ]}
                    onPress={() => {
                      setViewMonth(idx);
                      setPickerMode('calendar');
                    }}
                  >
                    <Text
                      style={[
                        styles.calendarGridChipText,
                        isSelected && styles.calendarGridChipTextSelected,
                      ]}
                    >
                      {mLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {pickerMode === 'year' && (
            <ScrollView
              style={styles.calendarYearScroll}
              contentContainerStyle={styles.calendarSubGrid}
              showsVerticalScrollIndicator={true}
            >
              {yearOptions.map((yr) => {
                const isSelected = yr === viewYear;
                return (
                  <TouchableOpacity
                    key={yr}
                    style={[
                      styles.calendarGridChip,
                      isSelected && styles.calendarGridChipSelected,
                    ]}
                    onPress={() => {
                      setViewYear(yr);
                      setPickerMode('calendar');
                    }}
                  >
                    <Text
                      style={[
                        styles.calendarGridChipText,
                        isSelected && styles.calendarGridChipTextSelected,
                      ]}
                    >
                      {yr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {pickerMode === 'calendar' && (
            <View>
              <View style={styles.calendarWeekRow}>
                {WEEKDAYS.map((w) => (
                  <Text key={w} style={styles.calendarWeekText}>
                    {w}
                  </Text>
                ))}
              </View>

              <View style={styles.calendarGrid}>
                {calendarCells.map((day, idx) => {
                  if (!day) {
                    return <View key={`empty-${idx}`} style={styles.calendarDayCell} />;
                  }

                  const candidateStr = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
                  const isSelected = value === candidateStr;
                  const candidateDate = new Date(viewYear, viewMonth, day);
                  const isFuture = candidateDate > today;

                  return (
                    <TouchableOpacity
                      key={candidateStr}
                      style={[
                        styles.calendarDayCell,
                        isSelected && styles.calendarDayCellSelected,
                        isFuture && styles.calendarDayCellDisabled,
                      ]}
                      disabled={isFuture}
                      onPress={() => handlePickDay(day)}
                    >
                      <Text
                        style={[
                          styles.calendarDayText,
                          isSelected && styles.calendarDayTextSelected,
                          isFuture && styles.calendarDayTextDisabled,
                        ]}
                      >
                        {day}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          <View style={styles.calendarFooterRow}>
            <TouchableOpacity
              style={styles.calendarCancelBtn}
              onPress={onClose}
            >
              <Text style={styles.calendarCancelBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

export default function App() {
  const keyboardHeight = useKeyboardHeight();
  const { width: screenWidth } = useWindowDimensions();
  const pagerRef = useRef(null);

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [initializing, setInitializing] = useState(true);

  const [activeTab, setActiveTab] = useState('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyEligible, setOnlyEligible] = useState(false);
  const [selectedScholarship, setSelectedScholarship] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [scholarships, setScholarships] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [myApplications, setMyApplications] = useState([]);
  const [studentAppLock, setStudentAppLock] = useState(null);
  const [schoolIdAppLock, setSchoolIdAppLock] = useState(null);
  const [identityAppLock, setIdentityAppLock] = useState(null);
  const [checklists, setChecklists] = useState({});

  const navigateToTab = useCallback(
    (tabKey) => {
      Keyboard.dismiss();
      setActiveTab(tabKey);
      const index = TAB_KEYS.indexOf(tabKey);
      if (index >= 0 && pagerRef.current) {
        pagerRef.current.scrollTo({ x: index * screenWidth, animated: true });
      }
    },
    [screenWidth]
  );

  const handlePagerMomentumEnd = useCallback(
    (e) => {
      const offsetX = e.nativeEvent.contentOffset.x;
      const pageIndex = Math.round(offsetX / Math.max(1, screenWidth));
      const nextKey = TAB_KEYS[pageIndex];
      if (nextKey && nextKey !== activeTab) {
        Keyboard.dismiss();
        setActiveTab(nextKey);
      }
    },
    [screenWidth, activeTab]
  );

  useEffect(() => {
    const unsubAuth = subscribeAuth((currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setProfile(null);
        setMyApplications([]);
        setStudentAppLock(null);
        setSchoolIdAppLock(null);
        setIdentityAppLock(null);
        setChecklists({});
        setInitializing(false);
      }
    });
    return unsubAuth;
  }, []);

  useEffect(() => {
    if (!user) return;

    const unsubProfile = dbOnValue(`users/${user.uid}`, (val) => {
      setProfile(val || null);
      setInitializing(false);
    });

    const unsubScholarships = dbOnValue('scholarships', (data) => {
      const obj = data || {};
      const list = Object.keys(obj).map((id) => ({ id, ...obj[id] }));
      setScholarships(list);
    });

    const unsubAnnouncements = dbOnValue('announcements', (data) => {
      const obj = data || {};
      const active = Object.keys(obj)
        .map((id) => ({ id, ...obj[id] }))
        .filter((item) => item.active);
      setAnnouncements(active);
    });

    const unsubApps = dbOnValue('applications', (data) => {
      const obj = data || {};
      const mine = Object.keys(obj)
        .map((id) => ({ id, ...obj[id] }))
        .filter((app) => app.studentId === user.uid)
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setMyApplications(mine);
    });

    const unsubLock = dbOnValue(`studentApplications/${user.uid}`, (data) => {
      setStudentAppLock(data || null);
    });

    const unsubChecklists = dbOnValue(`checklists/${user.uid}`, (data) => {
      setChecklists(data || {});
    });

    return () => {
      unsubProfile();
      unsubScholarships();
      unsubAnnouncements();
      unsubApps();
      unsubLock();
      unsubChecklists();
    };
  }, [user]);

  useEffect(() => {
    if (!profile) return;
    const sidKey = normalizeSchoolId(profile.schoolId);
    const idKey = buildIdentityKey(
      profile.lastName,
      profile.firstName,
      profile.birthdate
    );

    const unsubSid = sidKey
      ? dbOnValue(`appliedBySchoolId/${sidKey}`, (val) =>
          setSchoolIdAppLock(val || null)
        )
      : () => {};

    const unsubId =
      profile.lastName && profile.firstName && profile.birthdate
        ? dbOnValue(`appliedByIdentity/${idKey}`, (val) =>
            setIdentityAppLock(val || null)
          )
        : () => {};

    return () => {
      unsubSid();
      unsubId();
    };
  }, [profile]);

  const existingApplication = useMemo(() => {
    if (myApplications.length > 0) return myApplications[0];
    if (studentAppLock) return studentAppLock;
    if (schoolIdAppLock) return schoolIdAppLock;
    if (identityAppLock) return identityAppLock;
    return null;
  }, [myApplications, studentAppLock, schoolIdAppLock, identityAppLock]);

  const liveSelectedScholarship = useMemo(() => {
    if (!selectedScholarship) return null;
    return (
      scholarships.find((s) => s.id === selectedScholarship.id) ||
      selectedScholarship
    );
  }, [scholarships, selectedScholarship]);

  const checkBarangayMatch = useCallback(
    (scholarship) => {
      if (!profile) return false;
      const scope = (scholarship.barangayScope || 'All').trim().toLowerCase();
      const userBrgy = (profile.barangay || '').trim().toLowerCase();
      if (!userBrgy) return false;
      return scope.includes('all') || scope.includes(userBrgy);
    },
    [profile]
  );

  const runSystemVerification = useCallback(
    (scholarship) => {
      if (!scholarship) {
        return {
          passed: false,
          checks: [],
          firstError: 'Please select a scholarship program before proceeding.',
          failedKey: 'availability',
        };
      }

      const checks = [];

      const hasExisting = !!existingApplication;
      checks.push({
        key: 'single_grant',
        label: 'One-Scholarship Policy (Account, School ID & Identity)',
        passed: !hasExisting,
        detail: !hasExisting
          ? 'No prior scholarship application found for this student'
          : `Under the One-Scholarship Fair Policy, your account and School ID are already bound to "${existingApplication.scholarshipTitle}".`,
      });

      const hasPersonal =
        Boolean((profile?.firstName || '').trim()) &&
        Boolean((profile?.lastName || '').trim()) &&
        Number(profile?.age || 0) >= 14 &&
        Boolean((profile?.sex || '').trim()) &&
        /^\d{4}-\d{2}-\d{2}$/.test((profile?.birthdate || '').trim());

      checks.push({
        key: 'personal',
        label: 'Personal Identity & Age/Birthdate Check',
        passed: hasPersonal,
        detail: hasPersonal
          ? `${profile.name} • ${profile.age} yrs old (${profile.sex}) • DOB: ${profile.birthdate}`
          : 'Please complete your First Name, Last Name, Birthdate, Age, and Gender in the Registry Profile tab.',
      });

      const sidClean = normalizeSchoolId(profile?.schoolId);
      const univClean = (profile?.university || '').trim();
      const hasAcademic = sidClean.length >= 4 && univClean.length >= 2;

      checks.push({
        key: 'academic',
        label: 'University & School ID Verification',
        passed: hasAcademic,
        detail: hasAcademic
          ? `ID: ${profile.schoolId} • ${univClean}`
          : 'A valid School ID number and University Attended are required in your Registry Profile.',
      });

      const barangay = (profile?.barangay || '').trim();
      const residencyOk = checkBarangayMatch(scholarship);
      checks.push({
        key: 'residency',
        label: 'Barangay Residency Eligibility',
        passed: residencyOk,
        detail: residencyOk
          ? `Brgy. ${barangay} matches "${scholarship.barangayScope}"`
          : `Your registered residence (Brgy. ${barangay || 'Not Set'}) is outside the eligible scope ("${scholarship.barangayScope}") for this grant.`,
      });

      const reqs = scholarship.requirements || [];
      const userChecks = checklists[scholarship.id] || {};
      const checkedCount = reqs.filter((_, idx) => !!userChecks[idx]).length;
      const allReqsChecked = reqs.length === 0 || checkedCount === reqs.length;

      checks.push({
        key: 'requirements',
        label: 'Required Documents Readiness',
        passed: allReqsChecked,
        detail: allReqsChecked
          ? `All ${reqs.length} required document(s) verified ready`
          : `Please confirm readiness for all required documents above (${checkedCount} of ${reqs.length} checked).`,
      });

      const remaining = Math.max(
        0,
        Number(scholarship.totalSlots || 0) - Number(scholarship.filledSlots || 0)
      );
      const todayStr = new Date().toISOString().slice(0, 10);
      const deadlineStr = (scholarship.deadline || '').trim();
      const notExpired =
        !/^\d{4}-\d{2}-\d{2}$/.test(deadlineStr) || deadlineStr >= todayStr;
      const grantAvailable =
        scholarship.status === 'open' && remaining > 0 && notExpired;

      checks.push({
        key: 'availability',
        label: 'Scholarship Slots & Deadline Check',
        passed: grantAvailable,
        detail: grantAvailable
          ? `Open • ${remaining} slot(s) left (Deadline: ${deadlineStr || 'TBA'})`
          : !notExpired
          ? `The application period for this grant closed on ${deadlineStr}.`
          : 'This scholarship program is currently closed or has reached its maximum slot allocation.',
      });

      const failedCheck = checks.find((c) => !c.passed);
      return {
        passed: !failedCheck,
        checks,
        firstError: failedCheck ? failedCheck.detail : null,
        failedKey: failedCheck ? failedCheck.key : null,
      };
    },
    [existingApplication, profile, checkBarangayMatch, checklists]
  );

  const selectedVerification = useMemo(
    () => runSystemVerification(liveSelectedScholarship),
    [runSystemVerification, liveSelectedScholarship]
  );

  const portalSummary = useMemo(() => {
    const openGrants = scholarships.filter(
      (s) => s.status === 'open' && (s.totalSlots || 0) - (s.filledSlots || 0) > 0
    );
    const totalRemainingSlots = openGrants.reduce(
      (acc, s) => acc + Math.max(0, (s.totalSlots || 0) - (s.filledSlots || 0)),
      0
    );
    const matchingGrants = openGrants.filter((s) => checkBarangayMatch(s)).length;
    return {
      openCount: openGrants.length,
      totalRemainingSlots,
      matchingGrants,
    };
  }, [scholarships, checkBarangayMatch]);

  const filteredScholarships = useMemo(() => {
    return scholarships.filter((item) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (item.title || '').toLowerCase().includes(q) ||
        (item.provider || '').toLowerCase().includes(q) ||
        (item.barangayScope || '').toLowerCase().includes(q);
      const matchesElig = !onlyEligible || checkBarangayMatch(item);
      return matchesSearch && matchesElig;
    });
  }, [scholarships, searchQuery, onlyEligible, checkBarangayMatch]);

  const toggleRequirement = async (scholarshipId, reqIndex) => {
    if (!user) return;
    const current = checklists[scholarshipId]?.[reqIndex] || false;
    await dbSet(
      `checklists/${user.uid}/${scholarshipId}/${reqIndex}`,
      !current
    );
  };

  const handleApply = async (scholarship) => {
    if (!user || !profile || submitting) return;

    const verification = runSystemVerification(scholarship);
    if (!verification.passed) {
      Alert.alert(
        getVerificationErrorTitle(verification.failedKey),
        verification.firstError
      );
      return;
    }

    setSubmitting(true);
    try {
      const sidKey = normalizeSchoolId(profile.schoolId);
      const idKey = buildIdentityKey(
        profile.lastName,
        profile.firstName,
        profile.birthdate
      );

      const [existingUidApp, existingSidApp, existingIdApp] = await Promise.all([
        dbGet(`studentApplications/${user.uid}`),
        dbGet(`appliedBySchoolId/${sidKey}`),
        dbGet(`appliedByIdentity/${idKey}`),
      ]);

      if (existingUidApp || existingSidApp || existingIdApp) {
        const prior = existingUidApp || existingSidApp || existingIdApp;
        Alert.alert(
          'One-Scholarship Policy Restriction',
          `Official registry records show that School ID ${profile.schoolId} (${profile.name}) has already submitted an application for "${prior.scholarshipTitle}". Only one scholarship application is permitted per student.`
        );
        setSubmitting(false);
        return;
      }

      const now = Date.now();
      const fullName =
        profile.name ||
        formatFullName(profile.firstName, profile.middleInitial, profile.lastName);

      const lockSummary = {
        uid: user.uid,
        studentName: fullName,
        schoolId: profile.schoolId,
        university: profile.university,
        scholarshipId: scholarship.id,
        scholarshipTitle: scholarship.title,
        status: 'pending',
        timestamp: now,
      };

      await Promise.all([
        dbSet(`studentApplications/${user.uid}`, lockSummary),
        dbSet(`appliedBySchoolId/${sidKey}`, lockSummary),
        dbSet(`appliedByIdentity/${idKey}`, lockSummary),
      ]);

      await dbPush('applications', {
        studentId: user.uid,
        studentFirstName: profile.firstName,
        studentMiddleInitial: profile.middleInitial || '',
        studentLastName: profile.lastName,
        studentName: fullName,
        studentAge: Number(profile.age),
        studentSex: profile.sex,
        studentBirthdate: profile.birthdate,
        studentSchoolId: profile.schoolId,
        studentUniversity: profile.university,
        studentBarangay: profile.barangay,
        studentEmail: profile.email || user.email,
        scholarshipId: scholarship.id,
        scholarshipTitle: scholarship.title,
        status: 'pending',
        verifiedBySystem: true,
        remarks: 'System-verified student details. Waiting for Barangay/SK review.',
        timestamp: now,
      });

      Alert.alert(
        'Official Pre-Application Submitted',
        'Your application has been transmitted to the Barangay & SK Scholarship Office and locked to your School ID. You may monitor status updates in the My Application tab.'
      );
      setSelectedScholarship(null);
      navigateToTab('applications');
    } catch (err) {
      Alert.alert(
        'Application Transmission Error',
        `Unable to submit your application to the Barangay Office (${err.message || 'Connection interrupted'}). Please check your internet connection and try again.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (initializing) {
    return (
      <View style={styles.centerScreen}>
        <View style={styles.civicSealLarge}>
          <Text style={styles.civicSealStar}>★</Text>
        </View>
        <ActivityIndicator size="large" color="#0F766E" style={{ marginTop: 8 }} />
        <Text style={styles.loadingTitle}>Cebu Barangay Scholarship Finder</Text>
        <Text style={styles.mutedText}>
          Connecting to Official LGU &amp; SK Registry...
        </Text>
      </View>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const isProfileComplete = Boolean(
    profile?.firstName && profile?.lastName && profile?.schoolId && profile?.barangay
  );

  const isHomeTyping = activeTab === 'home' && keyboardHeight > 0;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.govTopStrip}>
        <Text style={styles.govTopStripText}>
          ★ REPUBLIC OF THE PHILIPPINES • CEBU LGU &amp; SK PORTAL
        </Text>
      </View>

      <View style={[styles.header, isHomeTyping && styles.headerCompact]}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerBrandRow}>
            <View style={styles.civicSealSmall}>
              <Text style={styles.civicSealSmallStar}>★</Text>
            </View>
            <View style={styles.flex1}>
              <Text style={styles.headerOfficeLabel}>
                SANGGUNIANG KABATAAN &amp; BARANGAY OFFICE
              </Text>
              <Text style={styles.headerTitle} numberOfLines={1}>
                Cebu Scholarship Finder
              </Text>
            </View>
          </View>
        </View>

        {!isHomeTyping &&
          (isProfileComplete ? (
            <View style={styles.studentDashCard}>
              <View style={styles.studentDashHeaderBar}>
                <Text style={styles.studentDashPassLabel}>
                  OFFICIAL STUDENT REGISTRY PASS
                </Text>
                <Text style={styles.studentDashVerifiedBadge}>✓ VERIFIED</Text>
              </View>

              <View style={styles.studentDashTop}>
                <View style={styles.studentDashAvatar}>
                  <Text style={styles.studentDashAvatarText}>
                    {getInitials(profile.firstName, profile.lastName, user.email)}
                  </Text>
                </View>
                <View style={styles.flex1}>
                  <Text style={styles.studentDashName} numberOfLines={1}>
                    {profile.name}
                  </Text>
                  <Text style={styles.studentDashSub} numberOfLines={1}>
                    {profile.university || 'University Not Set'}
                  </Text>
                </View>
              </View>

              <View style={styles.studentDashBadgeRow}>
                <View style={styles.studentDashPill}>
                  <Text style={styles.studentDashPillText}>
                    ID: {profile.schoolId}
                  </Text>
                </View>
                <View style={styles.studentDashPill}>
                  <Text style={styles.studentDashPillText}>
                    Brgy. {profile.barangay}
                  </Text>
                </View>
                <View style={styles.studentDashPill}>
                  <Text style={styles.studentDashPillText}>
                    {profile.sex} • {profile.age} yrs
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.incompleteBanner}
              onPress={() => navigateToTab('profile')}
            >
              <Text style={styles.incompleteBannerTitle}>
                ACTION REQUIRED: COMPLETE REGISTRY PROFILE
              </Text>
              <Text style={styles.incompleteBannerText}>
                Signed in as {user.email}. Tap or swipe to Registry Profile to
                save your School ID, University, and Barangay →
              </Text>
            </TouchableOpacity>
          ))}
      </View>

      {/* HORIZONTAL SWIPEABLE DASHBOARD PAGER */}
      <ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        scrollEnabled={keyboardHeight === 0}
        onMomentumScrollEnd={handlePagerMomentumEnd}
        keyboardShouldPersistTaps="handled"
        style={styles.flex1}
      >
        {/* PAGE 1: SCHOLARSHIPS DIRECTORY */}
        <View style={[styles.flex1, { width: screenWidth }]}>
          {!isHomeTyping && announcements.length > 0 && (
            <View style={styles.announcementBox}>
              <View style={styles.announcementHeaderRow}>
                <Text style={styles.announcementLabel}>
                  OFFICIAL BARANGAY ADVISORY
                </Text>
                <Text style={styles.announcementLiveTag}>PINNED</Text>
              </View>
              <Text style={styles.announcementText}>
                {announcements[0].message}
              </Text>
            </View>
          )}

          {!isHomeTyping && existingApplication && (
            <TouchableOpacity
              style={styles.lockBanner}
              onPress={() => navigateToTab('applications')}
            >
              <Text style={styles.lockBannerTitle}>
                1-SCHOLARSHIP FAIR POLICY ACTIVE
              </Text>
              <Text style={styles.lockBannerText}>
                Active submission:{' '}
                <Text style={{ fontWeight: '700' }}>
                  {existingApplication.scholarshipTitle}
                </Text>
                . Tap or swipe left to view tracker →
              </Text>
            </TouchableOpacity>
          )}

          {!isHomeTyping && (
            <View style={styles.summaryStrip}>
              <View style={styles.summaryCell}>
                <Text style={styles.summaryNum}>{portalSummary.openCount}</Text>
                <Text style={styles.summaryCap}>Open Grants</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryCell}>
                <Text style={styles.summaryNum}>
                  {portalSummary.matchingGrants}
                </Text>
                <Text style={styles.summaryCap}>Barangay Match</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryCell}>
                <Text style={styles.summaryNum}>
                  {portalSummary.totalRemainingSlots}
                </Text>
                <Text style={styles.summaryCap}>Slots Left</Text>
              </View>
            </View>
          )}

          <View style={styles.searchRow}>
            <View style={styles.searchInputWrap}>
              <TextInput
                style={styles.searchInputInner}
                placeholder="Search grant, sponsor, or barangay..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  style={styles.clearSearchBtn}
                  onPress={() => setSearchQuery('')}
                >
                  <Text style={styles.clearSearchText}>✕</Text>
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={[
                styles.filterChip,
                onlyEligible && styles.filterChipActive,
              ]}
              onPress={() => setOnlyEligible((prev) => !prev)}
            >
              <Text
                style={[
                  styles.filterChipText,
                  onlyEligible && styles.filterChipTextActive,
                ]}
              >
                {onlyEligible ? '✓ Eligible' : 'All'}
              </Text>
            </TouchableOpacity>

            {isHomeTyping && (
              <TouchableOpacity
                style={styles.doneKeyboardChip}
                onPress={() => Keyboard.dismiss()}
              >
                <Text style={styles.doneKeyboardText}>Done</Text>
              </TouchableOpacity>
            )}
          </View>

          <FlatList
            data={filteredScholarships}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={[
              styles.listPadding,
              { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 28 : 24 },
            ]}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>No scholarships found</Text>
                <Text style={styles.mutedText}>
                  Wait for your Barangay Admin to publish grants or adjust your
                  search filter.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const total = Number(item.totalSlots || 0);
              const filled = Number(item.filledSlots || 0);
              const remaining = Math.max(0, total - filled);
              const fillPct =
                total > 0 ? Math.min(100, Math.round((filled / total) * 100)) : 0;

              const deadlineInfo = getDeadlineStatus(item.deadline);
              const isOpen =
                item.status === 'open' && remaining > 0 && !deadlineInfo.expired;
              const isEligible = checkBarangayMatch(item);
              const appliedToThis =
                existingApplication?.scholarshipId === item.id;
              const lockedByOther =
                !!existingApplication && !appliedToThis;

              return (
                <TouchableOpacity
                  style={[
                    styles.card,
                    isOpen && isEligible && !lockedByOther
                      ? styles.cardEligibleBorder
                      : null,
                    lockedByOther && { opacity: 0.72 },
                  ]}
                  onPress={() => {
                    Keyboard.dismiss();
                    setSelectedScholarship(item);
                  }}
                >
                  <View style={styles.cardTopRow}>
                    <View
                      style={[
                        styles.badge,
                        { backgroundColor: isOpen ? '#D1FAE5' : '#FEE2E2' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          { color: isOpen ? '#065F46' : '#991B1B' },
                        ]}
                      >
                        {isOpen
                          ? 'OPEN'
                          : item.status === 'closed'
                          ? 'CLOSED'
                          : deadlineInfo.expired
                          ? 'ENDED'
                          : 'SLOTS FULL'}
                      </Text>
                    </View>

                    {isEligible ? (
                      <View
                        style={[styles.badge, { backgroundColor: '#E0F2FE' }]}
                      >
                        <Text style={[styles.badgeText, { color: '#0369A1' }]}>
                          ✓ Residency Eligible
                        </Text>
                      </View>
                    ) : (
                      <View
                        style={[styles.badge, { backgroundColor: '#F1F5F9' }]}
                      >
                        <Text style={[styles.badgeText, { color: '#64748B' }]}>
                          Outside Barangay
                        </Text>
                      </View>
                    )}

                    {deadlineInfo.urgent && isOpen && (
                      <View
                        style={[styles.badge, { backgroundColor: '#FEF3C7' }]}
                      >
                        <Text style={[styles.badgeText, { color: '#B45309' }]}>
                          Closing Soon
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.cardProvider}>
                    Sponsor: {item.provider} • Scope: {item.barangayScope || 'All Cebu'}
                  </Text>

                  <View style={styles.slotBarWrap}>
                    <View style={styles.slotBarHeader}>
                      <Text style={styles.slotBarText}>
                        Quota Filled: {filled} / {total} ({fillPct}%)
                      </Text>
                      <Text style={styles.slotBarRemaining}>
                        {remaining} slots left
                      </Text>
                    </View>
                    <View style={styles.slotTrack}>
                      <View
                        style={[
                          styles.slotFill,
                          {
                            width: `${fillPct}%`,
                            backgroundColor: isOpen ? '#0F766E' : '#94A3B8',
                          },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={styles.cardFooter}>
                    <Text style={styles.deadlineText}>
                      Deadline: {deadlineInfo.label}
                    </Text>
                    <Text
                      style={[
                        styles.ctaLink,
                        lockedByOther && { color: '#64748B' },
                      ]}
                    >
                      {appliedToThis
                        ? 'Applied ✓'
                        : lockedByOther
                        ? 'Locked (1-Grant Limit)'
                        : 'Verify & Apply →'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </View>

        {/* PAGE 2: MY APPLICATION STATUS TRACKER */}
        <View style={[styles.flex1, { width: screenWidth }]}>
          <FlatList
            data={myApplications}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listPadding}
            ListHeaderComponent={
              <View style={styles.policyNoteCard}>
                <Text style={styles.policyNoteTitle}>
                  Official Applicant Tracking • 1-Grant Fair Policy
                </Text>
                <Text style={styles.policyNoteBody}>
                  Bound to School ID {profile?.schoolId || 'N/A'} (
                  {profile?.name || 'Student'}). Decisions made by your Barangay
                  Admin update here in real time.
                </Text>
              </View>
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>No Applications Submitted</Text>
                <Text style={styles.mutedText}>
                  Swipe right to the Scholarships directory to verify your
                  details and apply.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const meta = STATUS_META[item.status] || STATUS_META.pending;
              const currentStep = meta.step || 1;
              const isRevision = item.status === 'needs_revision';

              return (
                <View style={styles.card}>
                  <View style={styles.cardTopRow}>
                    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                      <Text style={[styles.badgeText, { color: meta.text }]}>
                        {meta.label}
                      </Text>
                    </View>
                    <View style={styles.refCodePill}>
                      <Text style={styles.refCodeText}>
                        REF: {formatRefCode(item.id)}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.cardTitle}>{item.scholarshipTitle}</Text>
                  <Text style={styles.verifiedTag}>
                    ✓ {item.studentName} • ID: {item.studentSchoolId} (
                    {item.studentUniversity})
                  </Text>
                  <Text style={styles.mutedSmall}>
                    Submitted on{' '}
                    {item.timestamp
                      ? new Date(item.timestamp).toLocaleDateString()
                      : 'N/A'}
                  </Text>

                  <View style={styles.lifecycleBox}>
                    {[
                      { step: 1, label: 'Submitted' },
                      {
                        step: 2,
                        label: isRevision
                          ? 'Needs Revision'
                          : 'Review / Interview',
                      },
                      { step: 3, label: 'Approved' },
                    ].map((stage, idx) => {
                      const done = currentStep >= stage.step;
                      const alertStage = isRevision && stage.step === 2;
                      return (
                        <View key={stage.step} style={styles.lifecycleItem}>
                          <View style={styles.lifecycleTop}>
                            <View
                              style={[
                                styles.lifecycleDot,
                                done && {
                                  backgroundColor: alertStage
                                    ? '#DC2626'
                                    : '#0F766E',
                                  borderColor: alertStage ? '#DC2626' : '#0F766E',
                                },
                              ]}
                            >
                              <Text style={styles.lifecycleDotText}>
                                {done ? (alertStage ? '!' : '✓') : stage.step}
                              </Text>
                            </View>
                            {idx < 2 && (
                              <View
                                style={[
                                  styles.lifecycleLine,
                                  currentStep > stage.step && {
                                    backgroundColor: '#0F766E',
                                  },
                                ]}
                              />
                            )}
                          </View>
                          <Text
                            style={[
                              styles.lifecycleLabel,
                              done && {
                                color: alertStage ? '#B91C1C' : '#0F766E',
                                fontWeight: '700',
                              },
                            ]}
                          >
                            {stage.label}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  <View style={styles.remarkBox}>
                    <Text style={styles.remarkLabel}>
                      Official Barangay Office Remarks:
                    </Text>
                    <Text style={styles.remarkText}>
                      {item.remarks || 'No remarks yet.'}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        </View>

        {/* PAGE 3: REGISTRY PROFILE */}
        <View style={[styles.flex1, { width: screenWidth }]}>
          <ProfileScreen
            user={user}
            profile={profile}
            existingApplication={existingApplication}
            myApplications={myApplications}
          />
        </View>
      </ScrollView>

      {/* BOTTOM NAVIGATION BAR (LIFTED ABOVE PHONE TOUCHSCREEN BUTTONS) */}
      {keyboardHeight === 0 && (
        <View style={styles.tabBar}>
          {[
            { key: 'home', label: 'Scholarships' },
            {
              key: 'applications',
              label: `My Application (${myApplications.length}/1)`,
            },
            { key: 'profile', label: 'Registry Profile' },
          ].map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={styles.tabItem}
              onPress={() => navigateToTab(tab.key)}
            >
              <Text
                style={[
                  styles.tabText,
                  activeTab === tab.key && styles.tabTextActive,
                ]}
                numberOfLines={1}
              >
                {tab.label}
              </Text>
              {activeTab === tab.key && <View style={styles.tabIndicator} />}
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Scholarship Details + Document Readiness Bar + Verification Modal */}
      <Modal
        visible={!!liveSelectedScholarship}
        animationType="slide"
        onRequestClose={() => setSelectedScholarship(null)}
      >
        {liveSelectedScholarship && (
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.govTopStrip}>
              <Text style={styles.govTopStripText}>
                OFFICIAL GRANT ELIGIBILITY &amp; DOCUMENT VERIFICATION
              </Text>
            </View>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setSelectedScholarship(null)}>
                <Text style={styles.backBtn}>← Back</Text>
              </TouchableOpacity>
              <Text style={styles.modalHeaderTitle}>
                Scholarship Verification
              </Text>
              <View style={{ width: 48 }} />
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              <View style={styles.detailHeroCard}>
                <Text style={styles.detailTitle}>
                  {liveSelectedScholarship.title}
                </Text>
                <Text style={styles.detailSub}>
                  {liveSelectedScholarship.provider} •{' '}
                  {liveSelectedScholarship.barangayScope}
                </Text>

                <View style={styles.statsRow}>
                  <View style={styles.statBox}>
                    <Text style={styles.statValue}>
                      {Math.max(
                        0,
                        (liveSelectedScholarship.totalSlots || 0) -
                          (liveSelectedScholarship.filledSlots || 0)
                      )}{' '}
                      / {liveSelectedScholarship.totalSlots || 0}
                    </Text>
                    <Text style={styles.statLabel}>Slots Left</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statValue}>
                      {liveSelectedScholarship.minGwa || 'Any'}
                    </Text>
                    <Text style={styles.statLabel}>Min. GWA</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statValue}>
                      {liveSelectedScholarship.deadline || 'TBA'}
                    </Text>
                    <Text style={styles.statLabel}>Deadline</Text>
                  </View>
                </View>

                {!!liveSelectedScholarship.description && (
                  <Text style={styles.bodyText}>
                    {liveSelectedScholarship.description}
                  </Text>
                )}
              </View>

              {(() => {
                const reqs = liveSelectedScholarship.requirements || [];
                const userChecks = checklists[liveSelectedScholarship.id] || {};
                const checkedCount = reqs.filter((_, idx) => !!userChecks[idx]).length;
                const readinessPct =
                  reqs.length > 0
                    ? Math.round((checkedCount / reqs.length) * 100)
                    : 100;

                return (
                  <View style={styles.sectionBlock}>
                    <View style={styles.readinessHeader}>
                      <Text style={styles.sectionHeading}>
                        Required Documents Checklist
                      </Text>
                      <Text style={styles.readinessPct}>
                        {checkedCount}/{reqs.length} ({readinessPct}%)
                      </Text>
                    </View>
                    <View style={styles.slotTrack}>
                      <View
                        style={[
                          styles.slotFill,
                          {
                            width: `${readinessPct}%`,
                            backgroundColor:
                              readinessPct === 100 ? '#059669' : '#0F766E',
                          },
                        ]}
                      />
                    </View>

                    {reqs.map((reqText, idx) => {
                      const checked = !!userChecks[idx];
                      return (
                        <TouchableOpacity
                          key={idx}
                          style={[
                            styles.checkRow,
                            checked && styles.checkRowChecked,
                          ]}
                          onPress={() =>
                            toggleRequirement(liveSelectedScholarship.id, idx)
                          }
                        >
                          <View
                            style={[
                              styles.checkbox,
                              checked && styles.checkboxChecked,
                            ]}
                          >
                            {checked && <Text style={styles.checkmark}>✓</Text>}
                          </View>
                          <Text
                            style={[
                              styles.checkLabel,
                              checked && styles.checkLabelDone,
                            ]}
                          >
                            {reqText}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                );
              })()}

              <View style={styles.auditBox}>
                <Text style={styles.auditTitle}>
                  Automated System Identity &amp; Eligibility Check
                </Text>
                {selectedVerification.checks.map((chk) => (
                  <View key={chk.key} style={styles.auditRow}>
                    <Text
                      style={[
                        styles.auditIcon,
                        { color: chk.passed ? '#059669' : '#DC2626' },
                      ]}
                    >
                      {chk.passed ? '✓' : '✕'}
                    </Text>
                    <View style={styles.flex1}>
                      <Text style={styles.auditCheckLabel}>{chk.label}</Text>
                      <Text
                        style={[
                          styles.auditCheckDetail,
                          { color: chk.passed ? '#475569' : '#B91C1C' },
                        ]}
                      >
                        {chk.detail}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>

              <TouchableOpacity
                style={[
                  styles.primaryBtn,
                  (!selectedVerification.passed || submitting) &&
                    styles.primaryBtnDisabled,
                ]}
                onPress={() => handleApply(liveSelectedScholarship)}
                disabled={submitting}
              >
                <Text style={styles.primaryBtnText}>
                  {submitting
                    ? 'Submitting Verified Application...'
                    : selectedVerification.passed
                    ? 'Submit Official Pre-Application'
                    : 'Complete All System Checks to Apply'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>
    </SafeAreaView>
  );
}

/* ---------------- STEP-BY-STEP AUTH & REGISTRATION SCREEN ---------------- */
function AuthScreen() {
  const keyboardHeight = useKeyboardHeight();
  const scrollRef = useRef(null);
  const cardTopY = useRef(0);
  const fieldOffsets = useRef({});

  const [isRegister, setIsRegister] = useState(false);
  const [regPage, setRegPage] = useState(1);

  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleInitial, setMiddleInitial] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [birthdateModalOpen, setBirthdateModalOpen] = useState(false);
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [genderDropdownOpen, setGenderDropdownOpen] = useState(false);

  const [schoolId, setSchoolId] = useState('');
  const [university, setUniversity] = useState('');
  const [barangay, setBarangay] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const scrollToField = (key) => {
    setTimeout(() => {
      const relativeY = fieldOffsets.current[key] ?? 0;
      const targetY = Math.max(0, cardTopY.current + relativeY - 24);
      scrollRef.current?.scrollTo({ y: targetY, animated: true });
    }, 140);
  };

  const handleBirthdateSelect = (val) => {
    setBirthdate(val);
    const computed = calculateAgeFromBirthdate(val.trim());
    if (computed !== null) {
      setAge(String(computed));
    }
  };

  const validatePageOne = () => {
    const cleanLast = lastName.trim();
    const cleanFirst = firstName.trim();
    const cleanBirth = birthdate.trim();
    const numericAge = Number(age);

    if (!cleanLast || !cleanFirst) {
      Alert.alert(
        'Incomplete Personal Information',
        'Please enter both your Last Name and First Name as they appear on your official school and barangay records.'
      );
      return false;
    }

    const computedAge = calculateAgeFromBirthdate(cleanBirth);
    if (computedAge === null) {
      Alert.alert(
        'Birthdate Selection Required',
        'Please select your official Date of Birth using the calendar picker to verify your applicant age.'
      );
      return false;
    }

    if (!numericAge || numericAge < 14 || numericAge > 70) {
      Alert.alert(
        'Applicant Age Requirement',
        'Student applicants must be between 14 and 70 years of age to register in the Cebu Barangay Scholarship Registry.'
      );
      return false;
    }

    if (Math.abs(numericAge - computedAge) > 1) {
      Alert.alert(
        'Age and Birthdate Mismatch',
        `Your entered age (${numericAge}) does not correspond with your selected birthdate (${cleanBirth}). Please verify your Date of Birth.`
      );
      return false;
    }

    if (gender !== 'Male' && gender !== 'Female') {
      Alert.alert(
        'Gender Selection Required',
        'Please select your gender from the dropdown menu before proceeding to the next registration step.'
      );
      return false;
    }

    return true;
  };

  const validatePageTwo = () => {
    const sidKey = normalizeSchoolId(schoolId);
    if (sidKey.length < 4) {
      Alert.alert(
        'Valid School ID Required',
        'Please enter your official School ID number (minimum of 4 alphanumeric characters) for student registry verification.'
      );
      return false;
    }

    if (university.trim().length < 2) {
      Alert.alert(
        'Educational Institution Required',
        'Please enter the complete name of the school, college, or university you are currently attending.'
      );
      return false;
    }

    if (barangay.trim().length < 2) {
      Alert.alert(
        'Cebu Barangay Residency Required',
        'Please enter your official Cebu barangay of residence so the system can match you with eligible community grants.'
      );
      return false;
    }

    return true;
  };

  const handleNextPage = () => {
    Keyboard.dismiss();
    if (regPage === 1 && validatePageOne()) {
      setRegPage(2);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } else if (regPage === 2 && validatePageTwo()) {
      setRegPage(3);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  };

  const handleSignIn = async () => {
    Keyboard.dismiss();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      Alert.alert(
        'Incomplete Sign-In Credentials',
        'Please enter both your registered email address and password to access the Cebu Barangay Scholarship Portal.'
      );
      return;
    }

    setLoading(true);
    try {
      await signInWithEmail(cleanEmail, password);
    } catch (err) {
      const notice = getSignInErrorAlert(err, cleanEmail);
      Alert.alert(notice.title, notice.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteRegistration = async () => {
    Keyboard.dismiss();
    if (!validatePageOne() || !validatePageTwo()) return;

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      Alert.alert(
        'Invalid Email Address',
        'Please enter a valid email address (e.g., juandelacruz@email.com) to serve as your official student portal login.'
      );
      return;
    }

    if (!password || password.length < 6) {
      Alert.alert(
        'Password Security Requirement',
        'For your account security, please create a password containing at least 6 characters.'
      );
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert(
        'Password Confirmation Mismatch',
        'The passwords you entered do not match. Please re-enter and confirm your password carefully.'
      );
      return;
    }

    const cleanLast = lastName.trim();
    const cleanFirst = firstName.trim();
    const cleanMI = middleInitial.trim().replace(/\.+$/, '').toUpperCase();
    const cleanBirth = birthdate.trim();
    const numericAge = Number(age);
    const cleanSchoolId = schoolId.trim().toUpperCase();
    const cleanUniv = university.trim();
    const cleanBrgy = barangay.trim();

    setLoading(true);

    let newUser = null;
    try {
      newUser = await signUpWithEmail(cleanEmail, password);
    } catch (authErr) {
      const notice = getSignUpErrorAlert(authErr, cleanEmail);
      Alert.alert(notice.title, notice.message);
      setLoading(false);
      return;
    }

    try {
      const sidKey = normalizeSchoolId(cleanSchoolId);
      const idKey = buildIdentityKey(cleanLast, cleanFirst, cleanBirth);

      const [existingSidUser, existingIdUser, existingSidApp, existingIdApp] =
        await Promise.all([
          dbGet(`registryBySchoolId/${sidKey}`),
          dbGet(`registryByIdentity/${idKey}`),
          dbGet(`appliedBySchoolId/${sidKey}`),
          dbGet(`appliedByIdentity/${idKey}`),
        ]);

      if (existingSidUser || existingIdUser || existingSidApp || existingIdApp) {
        await deleteCurrentAuthUser();

        if (existingSidApp || existingIdApp) {
          const priorApp = existingSidApp || existingIdApp;
          Alert.alert(
            'Scholarship Application Already on File',
            `A student matching School ID "${cleanSchoolId}" or your personal identity has already submitted an application for "${priorApp.scholarshipTitle}". Under the One-Scholarship Fair Policy, duplicate accounts and multiple applications are prohibited.`
          );
        } else if (existingSidUser) {
          Alert.alert(
            'Duplicate School ID Detected',
            `School ID "${existingSidUser.schoolId}" is already registered in the Cebu Barangay Scholarship Registry under ${existingSidUser.fullName}. Each student is permitted only one official portal account. Please sign in using your existing credentials.`
          );
        } else {
          Alert.alert(
            'Duplicate Student Identity Detected',
            `An official student record matching ${cleanFirst} ${cleanLast} (Born ${cleanBirth}) already exists in the Cebu Barangay Scholarship Registry under ${existingIdUser.fullName}. Duplicate accounts are not permitted.`
          );
        }
        setLoading(false);
        return;
      }

      const fullName = formatFullName(cleanFirst, cleanMI, cleanLast);
      const now = Date.now();

      await Promise.all([
        dbSet(`users/${newUser.uid}`, {
          lastName: cleanLast,
          firstName: cleanFirst,
          middleInitial: cleanMI,
          name: fullName,
          age: numericAge,
          sex: gender,
          birthdate: cleanBirth,
          schoolId: cleanSchoolId,
          university: cleanUniv,
          barangay: cleanBrgy,
          email: cleanEmail,
          role: 'student',
          createdAt: now,
        }),
        dbSet(`registryBySchoolId/${sidKey}`, {
          uid: newUser.uid,
          fullName,
          schoolId: cleanSchoolId,
          university: cleanUniv,
          email: cleanEmail,
          createdAt: now,
        }),
        dbSet(`registryByIdentity/${idKey}`, {
          uid: newUser.uid,
          fullName,
          schoolId: cleanSchoolId,
          birthdate: cleanBirth,
          email: cleanEmail,
          createdAt: now,
        }),
      ]);
    } catch (syncErr) {
      Alert.alert(
        'Registry Synchronization Notice',
        `Your portal login credentials were created, but your student profile could not be synced to the Barangay Registry (${syncErr.message || 'Network interruption'}). Please sign in and complete your details in the Registry Profile tab.`
      );
    } finally {
      setLoading(false);
    }
  };

  const pageTitles = {
    1: 'Personal Information',
    2: 'School & Barangay Details',
    3: 'Account Credentials',
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.govTopStrip}>
        <Text style={styles.govTopStripText}>
          ★ REPUBLIC OF THE PHILIPPINES • RA 10173 DATA PRIVACY PROTECTED
        </Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex1}
      >
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.authContainer,
            {
              justifyContent: keyboardHeight > 0 ? 'flex-start' : 'center',
              paddingBottom: keyboardHeight > 0 ? keyboardHeight + 48 : 36,
            },
          ]}
        >
          <View style={styles.civicSealLarge}>
            <Text style={styles.civicSealStar}>★</Text>
          </View>
          <Text style={styles.authOfficeLabel}>
            SANGGUNIANG KABATAAN &amp; BARANGAY OFFICE
          </Text>
          <Text style={styles.authBrand}>Cebu Barangay Scholarship Finder</Text>
          <Text style={styles.authTagline}>
            {isRegister
              ? pageTitles[regPage]
              : 'Official Student Educational Assistance & Grant Directory'}
          </Text>

          {!isRegister ? (
            <View
              style={styles.stepCard}
              onLayout={(e) => {
                cardTopY.current = e.nativeEvent.layout.y;
              }}
            >
              <View style={styles.stepCardHeader}>
                <Text style={styles.stepCardHeaderTitle}>Student Portal Sign In</Text>
                <Text style={styles.stepCardHeaderSub}>
                  Access verified barangay &amp; city scholarship grants
                </Text>
              </View>

              <View style={styles.stepFields}>
                <View
                  onLayout={(e) => {
                    fieldOffsets.current.loginEmail = e.nativeEvent.layout.y;
                  }}
                >
                  <Text style={styles.fieldLabel}>Email Address *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="student@email.com"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={email}
                    onChangeText={setEmail}
                    onFocus={() => scrollToField('loginEmail')}
                  />
                </View>

                <View
                  onLayout={(e) => {
                    fieldOffsets.current.loginPassword = e.nativeEvent.layout.y;
                  }}
                >
                  <Text style={styles.fieldLabel}>Password *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="••••••••"
                    placeholderTextColor="#94A3B8"
                    secureTextEntry
                    value={password}
                    onChangeText={setPassword}
                    onFocus={() => scrollToField('loginPassword')}
                  />
                </View>

                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={handleSignIn}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Sign In to Portal</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View
              style={styles.stepCard}
              onLayout={(e) => {
                cardTopY.current = e.nativeEvent.layout.y;
              }}
            >
              <View style={styles.stepCardHeader}>
                <Text style={styles.stepCardHeaderTitle}>
                  Official Student Registration
                </Text>
                <Text style={styles.stepCardHeaderSub}>
                  {pageTitles[regPage]}
                </Text>
              </View>

              <View style={styles.progressTrackRow}>
                {[1, 2, 3].map((stepIndex) => (
                  <View
                    key={stepIndex}
                    style={[
                      styles.progressSegment,
                      stepIndex <= regPage && styles.progressSegmentActive,
                    ]}
                  />
                ))}
              </View>

              {regPage === 1 && (
                <View style={styles.stepFields}>
                  <View
                    onLayout={(e) => {
                      fieldOffsets.current.lastName = e.nativeEvent.layout.y;
                    }}
                  >
                    <Text style={styles.fieldLabel}>Last Name *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g., Dela Cruz"
                      placeholderTextColor="#94A3B8"
                      value={lastName}
                      onChangeText={setLastName}
                      onFocus={() => scrollToField('lastName')}
                    />
                  </View>

                  <View
                    style={styles.rowGap}
                    onLayout={(e) => {
                      fieldOffsets.current.firstName = e.nativeEvent.layout.y;
                    }}
                  >
                    <View style={{ flex: 2 }}>
                      <Text style={styles.fieldLabel}>First Name *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="e.g., Juan"
                        placeholderTextColor="#94A3B8"
                        value={firstName}
                        onChangeText={setFirstName}
                        onFocus={() => scrollToField('firstName')}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>M.I. (Optional)</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="A"
                        placeholderTextColor="#94A3B8"
                        maxLength={4}
                        autoCapitalize="characters"
                        value={middleInitial}
                        onChangeText={setMiddleInitial}
                        onFocus={() => scrollToField('firstName')}
                      />
                    </View>
                  </View>

                  <View
                    style={styles.rowGap}
                    onLayout={(e) => {
                      fieldOffsets.current.birthdate = e.nativeEvent.layout.y;
                    }}
                  >
                    <View style={{ flex: 2 }}>
                      <Text style={styles.fieldLabel}>Birthdate *</Text>
                      <TouchableOpacity
                        style={styles.dropdownTrigger}
                        onPress={() => {
                          Keyboard.dismiss();
                          setBirthdateModalOpen(true);
                        }}
                      >
                        <Text
                          style={[
                            styles.dropdownTriggerText,
                            !birthdate && { color: '#94A3B8' },
                          ]}
                        >
                          {birthdate || 'Select Birthdate'}
                        </Text>
                        <Text style={styles.dropdownChevron}>📅</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Age *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="20"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                        maxLength={2}
                        value={age}
                        onChangeText={setAge}
                        onFocus={() => scrollToField('birthdate')}
                      />
                    </View>
                  </View>

                  <Text style={styles.fieldLabel}>Gender *</Text>
                  <TouchableOpacity
                    style={styles.dropdownTrigger}
                    onPress={() => {
                      Keyboard.dismiss();
                      setGenderDropdownOpen(true);
                    }}
                  >
                    <Text
                      style={[
                        styles.dropdownTriggerText,
                        !gender && { color: '#94A3B8' },
                      ]}
                    >
                      {gender || 'Select Gender'}
                    </Text>
                    <Text style={styles.dropdownChevron}>▼</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={handleNextPage}
                  >
                    <Text style={styles.primaryBtnText}>Next →</Text>
                  </TouchableOpacity>
                </View>
              )}

              {regPage === 2 && (
                <View style={styles.stepFields}>
                  <View
                    onLayout={(e) => {
                      fieldOffsets.current.schoolId = e.nativeEvent.layout.y;
                    }}
                  >
                    <Text style={styles.fieldLabel}>School ID Number *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g., 23-104921"
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="characters"
                      value={schoolId}
                      onChangeText={setSchoolId}
                      onFocus={() => scrollToField('schoolId')}
                    />
                  </View>

                  <View
                    onLayout={(e) => {
                      fieldOffsets.current.university = e.nativeEvent.layout.y;
                    }}
                  >
                    <Text style={styles.fieldLabel}>University Attended *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g., University of Cebu"
                      placeholderTextColor="#94A3B8"
                      value={university}
                      onChangeText={setUniversity}
                      onFocus={() => scrollToField('university')}
                    />
                  </View>

                  <View
                    onLayout={(e) => {
                      fieldOffsets.current.barangay = e.nativeEvent.layout.y;
                    }}
                  >
                    <Text style={styles.fieldLabel}>Barangay *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g., Lahug, Guadalupe, Talamban"
                      placeholderTextColor="#94A3B8"
                      value={barangay}
                      onChangeText={setBarangay}
                      onFocus={() => scrollToField('barangay')}
                    />
                  </View>

                  <View style={styles.navBtnRow}>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      onPress={() => {
                        Keyboard.dismiss();
                        setRegPage(1);
                      }}
                    >
                      <Text style={styles.secondaryBtnText}>← Back</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
                      onPress={handleNextPage}
                    >
                      <Text style={styles.primaryBtnText}>Next →</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {regPage === 3 && (
                <View style={styles.stepFields}>
                  <View
                    onLayout={(e) => {
                      fieldOffsets.current.regEmail = e.nativeEvent.layout.y;
                    }}
                  >
                    <Text style={styles.fieldLabel}>Email Address *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="student@email.com"
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="none"
                      keyboardType="email-address"
                      value={email}
                      onChangeText={setEmail}
                      onFocus={() => scrollToField('regEmail')}
                    />
                  </View>

                  <View
                    onLayout={(e) => {
                      fieldOffsets.current.regPassword = e.nativeEvent.layout.y;
                    }}
                  >
                    <Text style={styles.fieldLabel}>
                      Password (min. 6 characters) *
                    </Text>
                    <TextInput
                      style={styles.input}
                      placeholder="••••••••"
                      placeholderTextColor="#94A3B8"
                      secureTextEntry
                      value={password}
                      onChangeText={setPassword}
                      onFocus={() => scrollToField('regPassword')}
                    />
                  </View>

                  <View
                    onLayout={(e) => {
                      fieldOffsets.current.confirmPassword = e.nativeEvent.layout.y;
                    }}
                  >
                    <Text style={styles.fieldLabel}>Confirm Password *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Re-enter password"
                      placeholderTextColor="#94A3B8"
                      secureTextEntry
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      onFocus={() => scrollToField('confirmPassword')}
                    />
                  </View>

                  <View style={styles.navBtnRow}>
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      onPress={() => {
                        Keyboard.dismiss();
                        setRegPage(2);
                      }}
                      disabled={loading}
                    >
                      <Text style={styles.secondaryBtnText}>← Back</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
                      onPress={handleCompleteRegistration}
                      disabled={loading}
                    >
                      {loading ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>
                          Create Account
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          )}

          <TouchableOpacity
            style={styles.switchAuthBtn}
            onPress={() => {
              Keyboard.dismiss();
              setIsRegister((prev) => !prev);
              setRegPage(1);
            }}
          >
            <Text style={styles.switchAuthText}>
              {isRegister
                ? 'Already have a Student Account? Sign In'
                : 'New Student Applicant? Register Here'}
            </Text>
          </TouchableOpacity>

          <Text style={styles.privacyFooterNote}>
            Protected under Republic Act No. 10173 (Data Privacy Act of 2012) •
            Official Cebu Barangay Scholarship Registry
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>

      <BirthdateCalendarModal
        visible={birthdateModalOpen}
        value={birthdate}
        onSelect={handleBirthdateSelect}
        onClose={() => setBirthdateModalOpen(false)}
      />

      <Modal
        visible={genderDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setGenderDropdownOpen(false)}
      >
        <TouchableOpacity
          style={styles.dropdownBackdrop}
          activeOpacity={1}
          onPress={() => setGenderDropdownOpen(false)}
        >
          <View style={styles.dropdownMenu}>
            <Text style={styles.dropdownMenuTitle}>Select Gender</Text>
            {GENDER_OPTIONS.map((opt) => {
              const selected = gender === opt;
              return (
                <TouchableOpacity
                  key={opt}
                  style={[
                    styles.dropdownOption,
                    selected && styles.dropdownOptionSelected,
                  ]}
                  onPress={() => {
                    setGender(opt);
                    setGenderDropdownOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.dropdownOptionText,
                      selected && styles.dropdownOptionTextSelected,
                    ]}
                  >
                    {opt}
                  </Text>
                  {selected && <Text style={styles.dropdownCheck}>✓</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

/* ---------------- FULL EDITABLE STUDENT PROFILE SCREEN ---------------- */
function ProfileScreen({ user, profile, existingApplication, myApplications }) {
  const keyboardHeight = useKeyboardHeight();
  const scrollRef = useRef(null);
  const fieldOffsets = useRef({});

  const [lastName, setLastName] = useState(profile?.lastName || '');
  const [firstName, setFirstName] = useState(profile?.firstName || '');
  const [middleInitial, setMiddleInitial] = useState(profile?.middleInitial || '');
  const [birthdate, setBirthdate] = useState(profile?.birthdate || '');
  const [birthdateModalOpen, setBirthdateModalOpen] = useState(false);
  const [age, setAge] = useState(profile?.age ? String(profile.age) : '');
  const [gender, setGender] = useState(profile?.sex || '');
  const [genderDropdownOpen, setGenderDropdownOpen] = useState(false);
  const [schoolId, setSchoolId] = useState(profile?.schoolId || '');
  const [university, setUniversity] = useState(profile?.university || '');
  const [barangay, setBarangay] = useState(profile?.barangay || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setLastName(profile.lastName || '');
    setFirstName(profile.firstName || '');
    setMiddleInitial(profile.middleInitial || '');
    setBirthdate(profile.birthdate || '');
    setAge(profile.age ? String(profile.age) : '');
    setGender(profile.sex || '');
    setSchoolId(profile.schoolId || '');
    setUniversity(profile.university || '');
    setBarangay(profile.barangay || '');
  }, [profile]);

  const scrollToProfileField = (key) => {
    setTimeout(() => {
      const y = fieldOffsets.current[key] ?? 0;
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 20), animated: true });
    }, 140);
  };

  const handleBirthdateSelect = (val) => {
    setBirthdate(val);
    const computed = calculateAgeFromBirthdate(val.trim());
    if (computed !== null) setAge(String(computed));
  };

  const handleSaveAllDetails = async () => {
    Keyboard.dismiss();

    const cleanLast = lastName.trim();
    const cleanFirst = firstName.trim();
    const cleanMI = middleInitial.trim().replace(/\.+$/, '').toUpperCase();
    const cleanBirth = birthdate.trim();
    const numericAge = Number(age);
    const cleanSex = gender.trim();
    const cleanSchoolId = schoolId.trim().toUpperCase();
    const cleanUniv = university.trim();
    const cleanBrgy = barangay.trim();

    if (!cleanLast || !cleanFirst) {
      Alert.alert(
        'Incomplete Personal Information',
        'Please enter both your Last Name and First Name as they appear on your official school and barangay records.'
      );
      return;
    }

    const computedAge = calculateAgeFromBirthdate(cleanBirth);
    if (computedAge === null) {
      Alert.alert(
        'Birthdate Selection Required',
        'Please select your official Date of Birth using the calendar picker.'
      );
      return;
    }

    if (!numericAge || numericAge < 14 || numericAge > 70) {
      Alert.alert(
        'Applicant Age Requirement',
        'Student applicants must be between 14 and 70 years of age in the Cebu Barangay Scholarship Registry.'
      );
      return;
    }

    if (Math.abs(numericAge - computedAge) > 1) {
      Alert.alert(
        'Age and Birthdate Mismatch',
        `Your entered age (${numericAge}) does not correspond with your selected birthdate (${cleanBirth}). Please verify your Date of Birth.`
      );
      return;
    }

    if (cleanSex !== 'Male' && cleanSex !== 'Female') {
      Alert.alert(
        'Gender Selection Required',
        'Please select your gender from the dropdown menu.'
      );
      return;
    }

    const newSidKey = normalizeSchoolId(cleanSchoolId);
    if (newSidKey.length < 4) {
      Alert.alert(
        'Valid School ID Required',
        'Please enter your official School ID number (minimum of 4 alphanumeric characters).'
      );
      return;
    }

    if (cleanUniv.length < 2) {
      Alert.alert(
        'Educational Institution Required',
        'Please enter the complete name of the school, college, or university you attend.'
      );
      return;
    }

    if (cleanBrgy.length < 2) {
      Alert.alert(
        'Cebu Barangay Residency Required',
        'Please enter your official Cebu barangay of residence.'
      );
      return;
    }

    const newIdKey = buildIdentityKey(cleanLast, cleanFirst, cleanBirth);
    const oldSidKey = normalizeSchoolId(profile?.schoolId);
    const oldIdKey =
      profile?.lastName && profile?.firstName && profile?.birthdate
        ? buildIdentityKey(profile.lastName, profile.firstName, profile.birthdate)
        : '';

    setSaving(true);
    try {
      const [sidOwner, idOwner, sidAppOwner, idAppOwner] = await Promise.all([
        dbGet(`registryBySchoolId/${newSidKey}`),
        dbGet(`registryByIdentity/${newIdKey}`),
        dbGet(`appliedBySchoolId/${newSidKey}`),
        dbGet(`appliedByIdentity/${newIdKey}`),
      ]);

      if (sidOwner && sidOwner.uid && sidOwner.uid !== user.uid) {
        Alert.alert(
          'School ID Already Assigned',
          `School ID "${cleanSchoolId}" is already registered to another student (${sidOwner.fullName}) in the Cebu Barangay Scholarship Registry. Please verify your School ID number.`
        );
        setSaving(false);
        return;
      }

      if (idOwner && idOwner.uid && idOwner.uid !== user.uid) {
        Alert.alert(
          'Duplicate Student Identity Conflict',
          `Another registered student account already matches ${cleanFirst} ${cleanLast} (Born ${cleanBirth}) in the Cebu Barangay Scholarship Registry.`
        );
        setSaving(false);
        return;
      }

      if (sidAppOwner && sidAppOwner.uid && sidAppOwner.uid !== user.uid) {
        Alert.alert(
          'Active Scholarship Lock Conflict',
          `School ID "${cleanSchoolId}" is already linked to an active scholarship application under another student account.`
        );
        setSaving(false);
        return;
      }

      if (idAppOwner && idAppOwner.uid && idAppOwner.uid !== user.uid) {
        Alert.alert(
          'Active Scholarship Lock Conflict',
          'Another student account matching your updated personal identity is already linked to an active scholarship application.'
        );
        setSaving(false);
        return;
      }

      const fullName = formatFullName(cleanFirst, cleanMI, cleanLast);
      const now = Date.now();
      const createdAt = profile?.createdAt || now;

      if (oldSidKey && oldSidKey !== newSidKey) {
        await dbRemove(`registryBySchoolId/${oldSidKey}`).catch(() => {});
      }
      if (oldIdKey && oldIdKey !== newIdKey) {
        await dbRemove(`registryByIdentity/${oldIdKey}`).catch(() => {});
      }

      await Promise.all([
        dbSet(`users/${user.uid}`, {
          lastName: cleanLast,
          firstName: cleanFirst,
          middleInitial: cleanMI,
          name: fullName,
          age: numericAge,
          sex: cleanSex,
          birthdate: cleanBirth,
          schoolId: cleanSchoolId,
          university: cleanUniv,
          barangay: cleanBrgy,
          email: profile?.email || user.email,
          role: 'student',
          createdAt,
          updatedAt: now,
        }),
        dbSet(`registryBySchoolId/${newSidKey}`, {
          uid: user.uid,
          fullName,
          schoolId: cleanSchoolId,
          university: cleanUniv,
          email: profile?.email || user.email,
          createdAt,
        }),
        dbSet(`registryByIdentity/${newIdKey}`, {
          uid: user.uid,
          fullName,
          schoolId: cleanSchoolId,
          birthdate: cleanBirth,
          email: profile?.email || user.email,
          createdAt,
        }),
      ]);

      const activeApp = myApplications[0] || existingApplication;
      if (activeApp) {
        if (oldSidKey && oldSidKey !== newSidKey) {
          await dbRemove(`appliedBySchoolId/${oldSidKey}`).catch(() => {});
        }
        if (oldIdKey && oldIdKey !== newIdKey) {
          await dbRemove(`appliedByIdentity/${oldIdKey}`).catch(() => {});
        }

        const updatedLockSummary = {
          uid: user.uid,
          studentName: fullName,
          schoolId: cleanSchoolId,
          university: cleanUniv,
          scholarshipId: activeApp.scholarshipId,
          scholarshipTitle: activeApp.scholarshipTitle,
          status: activeApp.status || 'pending',
          timestamp: activeApp.timestamp || now,
        };

        await Promise.all([
          dbSet(`studentApplications/${user.uid}`, updatedLockSummary),
          dbSet(`appliedBySchoolId/${newSidKey}`, updatedLockSummary),
          dbSet(`appliedByIdentity/${newIdKey}`, updatedLockSummary),
        ]);

        for (const appItem of myApplications) {
          await dbUpdate(`applications/${appItem.id}`, {
            studentFirstName: cleanFirst,
            studentMiddleInitial: cleanMI,
            studentLastName: cleanLast,
            studentName: fullName,
            studentAge: numericAge,
            studentSex: cleanSex,
            studentBirthdate: cleanBirth,
            studentSchoolId: cleanSchoolId,
            studentUniversity: cleanUniv,
            studentBarangay: cleanBrgy,
          });
        }
      }

      Alert.alert(
        'Official Registry Profile Updated',
        'Your personal and academic records have been saved and synchronized with the Barangay & SK Scholarship Office.'
      );
    } catch (err) {
      Alert.alert(
        'Registry Profile Update Failed',
        `Unable to save your updated details to the Cebu Barangay Scholarship Registry (${err.message || 'Connection interrupted'}). Please check your internet connection and try again.`
      );
    } finally {
      setSaving(false);
    }
  };

  const hasScholarship = !!existingApplication;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex1}
    >
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.listPadding,
          { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 48 : 28 },
        ]}
      >
        <View style={styles.card}>
          <View style={styles.profileBanner}>
            <View style={styles.profileAvatar}>
              <Text style={styles.profileAvatarText}>
                {getInitials(firstName, lastName, user.email)}
              </Text>
            </View>
            <View style={styles.flex1}>
              <Text style={styles.profileRegistryTag}>
                OFFICIAL STUDENT REGISTRY RECORD
              </Text>
              <Text style={styles.sectionHeading}>
                {formatFullName(firstName, middleInitial, lastName) || 'Student Profile'}
              </Text>
              <Text style={styles.mutedSmall}>{profile?.email || user.email}</Text>
            </View>
          </View>

          <View
            style={[
              styles.profileStatusBox,
              {
                backgroundColor: hasScholarship ? '#EFF6FF' : '#F0FDFA',
                borderColor: hasScholarship ? '#BFDBFE' : '#99F6E4',
              },
            ]}
          >
            <Text
              style={[
                styles.profileStatusTitle,
                { color: hasScholarship ? '#1D4ED8' : '#0F766E' },
              ]}
            >
              {hasScholarship
                ? '1/1 SCHOLARSHIP LIMIT ACTIVE (LOCKED)'
                : '0/1 SCHOLARSHIP APPLIED (ELIGIBLE)'}
            </Text>
            <Text
              style={[
                styles.profileStatusDesc,
                { color: hasScholarship ? '#1E3A8A' : '#115E59' },
              ]}
            >
              {hasScholarship
                ? `Currently applied to "${existingApplication.scholarshipTitle}". Editing your profile keeps this lock intact and updates the Admin Portal.`
                : 'You can edit any field below before or after applying. All changes sync live with the Admin Portal.'}
            </Text>
          </View>

          <View
            onLayout={(e) => {
              fieldOffsets.current.profLast = e.nativeEvent.layout.y;
            }}
          >
            <Text style={styles.label}>Last Name *</Text>
            <TextInput
              style={styles.input}
              value={lastName}
              onChangeText={setLastName}
              placeholder="Dela Cruz"
              onFocus={() => scrollToProfileField('profLast')}
            />
          </View>

          <View
            style={styles.rowGap}
            onLayout={(e) => {
              fieldOffsets.current.profFirst = e.nativeEvent.layout.y;
            }}
          >
            <View style={{ flex: 2 }}>
              <Text style={styles.label}>First Name *</Text>
              <TextInput
                style={styles.input}
                value={firstName}
                onChangeText={setFirstName}
                placeholder="Juan"
                onFocus={() => scrollToProfileField('profFirst')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>M.I. (Optional)</Text>
              <TextInput
                style={styles.input}
                value={middleInitial}
                onChangeText={setMiddleInitial}
                maxLength={4}
                autoCapitalize="characters"
                placeholder="A"
                onFocus={() => scrollToProfileField('profFirst')}
              />
            </View>
          </View>

          <View
            style={styles.rowGap}
            onLayout={(e) => {
              fieldOffsets.current.profBirth = e.nativeEvent.layout.y;
            }}
          >
            <View style={{ flex: 2 }}>
              <Text style={styles.label}>Birthdate *</Text>
              <TouchableOpacity
                style={styles.dropdownTrigger}
                onPress={() => {
                  Keyboard.dismiss();
                  setBirthdateModalOpen(true);
                }}
              >
                <Text
                  style={[
                    styles.dropdownTriggerText,
                    !birthdate && { color: '#94A3B8' },
                  ]}
                >
                  {birthdate || 'Select Birthdate'}
                </Text>
                <Text style={styles.dropdownChevron}>📅</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Age *</Text>
              <TextInput
                style={styles.input}
                value={age}
                onChangeText={setAge}
                keyboardType="numeric"
                maxLength={2}
                placeholder="20"
                onFocus={() => scrollToProfileField('profBirth')}
              />
            </View>
          </View>

          <Text style={styles.label}>Gender *</Text>
          <TouchableOpacity
            style={styles.dropdownTrigger}
            onPress={() => {
              Keyboard.dismiss();
              setGenderDropdownOpen(true);
            }}
          >
            <Text style={[styles.dropdownTriggerText, !gender && { color: '#94A3B8' }]}>
              {gender || 'Select Gender'}
            </Text>
            <Text style={styles.dropdownChevron}>▼</Text>
          </TouchableOpacity>

          <View
            onLayout={(e) => {
              fieldOffsets.current.profSchoolId = e.nativeEvent.layout.y;
            }}
          >
            <Text style={styles.label}>School ID Number *</Text>
            <TextInput
              style={styles.input}
              value={schoolId}
              onChangeText={setSchoolId}
              autoCapitalize="characters"
              placeholder="23-104921"
              onFocus={() => scrollToProfileField('profSchoolId')}
            />
          </View>

          <View
            onLayout={(e) => {
              fieldOffsets.current.profUniv = e.nativeEvent.layout.y;
            }}
          >
            <Text style={styles.label}>University Attended *</Text>
            <TextInput
              style={styles.input}
              value={university}
              onChangeText={setUniversity}
              placeholder="University of Cebu"
              onFocus={() => scrollToProfileField('profUniv')}
            />
          </View>

          <View
            onLayout={(e) => {
              fieldOffsets.current.profBrgy = e.nativeEvent.layout.y;
            }}
          >
            <Text style={styles.label}>Barangay *</Text>
            <TextInput
              style={styles.input}
              value={barangay}
              onChangeText={setBarangay}
              placeholder="Lahug"
              onFocus={() => scrollToProfileField('profBrgy')}
            />
          </View>

          <Text style={styles.label}>Registered Email Address (Login ID)</Text>
          <TextInput
            style={[styles.input, styles.inputReadonly]}
            value={profile?.email || user.email || ''}
            editable={false}
          />

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleSaveAllDetails}
            disabled={saving}
          >
            <Text style={styles.primaryBtnText}>
              {saving ? 'Saving & Syncing...' : 'Save All Profile Changes'}
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={signOutUser}>
          <Text style={styles.logoutBtnText}>Sign Out</Text>
        </TouchableOpacity>

        <BirthdateCalendarModal
          visible={birthdateModalOpen}
          value={birthdate}
          onSelect={handleBirthdateSelect}
          onClose={() => setBirthdateModalOpen(false)}
        />

        <Modal
          visible={genderDropdownOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setGenderDropdownOpen(false)}
        >
          <TouchableOpacity
            style={styles.dropdownBackdrop}
            activeOpacity={1}
            onPress={() => setGenderDropdownOpen(false)}
          >
            <View style={styles.dropdownMenu}>
              <Text style={styles.dropdownMenuTitle}>Select Gender</Text>
              {GENDER_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt}
                  style={[styles.dropdownOption, gender === opt && styles.dropdownOptionSelected]}
                  onPress={() => {
                    setGender(opt);
                    setGenderDropdownOpen(false);
                  }}
                >
                  <Text style={[styles.dropdownOptionText, gender === opt && styles.dropdownOptionTextSelected]}>
                    {opt}
                  </Text>
                  {gender === opt && <Text style={styles.dropdownCheck}>✓</Text>}
                </TouchableOpacity>
              ))}
            </View>
          </TouchableOpacity>
        </Modal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/* ---------------- COMPLETE CIVIC STYLES ---------------- */
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4F7F9',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  flex1: { flex: 1 },
  centerScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F4F7F9',
    gap: 8,
    padding: 24,
  },
  loadingTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 6,
  },
  govTopStrip: {
    backgroundColor: '#022C22',
    paddingVertical: 5,
    paddingHorizontal: 14,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#064E3B',
  },
  govTopStripText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FDE68A',
    letterSpacing: 0.8,
  },
  civicSealLarge: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: '#065F46',
    borderWidth: 2,
    borderColor: '#FBBF24',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  civicSealStar: {
    fontSize: 26,
    color: '#FDE68A',
    fontWeight: '900',
  },
  civicSealSmall: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#065F46',
    borderWidth: 1.5,
    borderColor: '#FBBF24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  civicSealSmallStar: {
    fontSize: 17,
    color: '#FDE68A',
    fontWeight: '900',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    backgroundColor: '#0F766E',
    gap: 10,
  },
  headerCompact: {
    paddingVertical: 9,
    gap: 0,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  headerBrandRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerOfficeLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#A7F3D0',
    letterSpacing: 0.7,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  studentDashCard: {
    backgroundColor: 'rgba(2, 44, 34, 0.62)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    gap: 9,
  },
  studentDashHeaderBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
    paddingBottom: 6,
  },
  studentDashPassLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FDE68A',
    letterSpacing: 0.8,
  },
  studentDashVerifiedBadge: {
    fontSize: 9,
    fontWeight: '800',
    color: '#6EE7B7',
    letterSpacing: 0.6,
  },
  studentDashTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  studentDashAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FBBF24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentDashAvatarText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
  },
  studentDashName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  studentDashSub: {
    fontSize: 12,
    color: '#CCFBF1',
    marginTop: 1,
  },
  studentDashBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  studentDashPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  studentDashPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ECFDF5',
  },
  incompleteBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  incompleteBannerTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
  },
  incompleteBannerText: {
    fontSize: 12,
    color: '#78350F',
    marginTop: 2,
    fontWeight: '600',
  },
  announcementBox: {
    backgroundColor: '#FFFBEB',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  announcementHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  announcementLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
    letterSpacing: 0.6,
  },
  announcementLiveTag: {
    fontSize: 9,
    fontWeight: '800',
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  announcementText: { fontSize: 13, color: '#78350F', marginTop: 3 },
  lockBanner: {
    backgroundColor: '#EFF6FF',
    borderBottomWidth: 1,
    borderBottomColor: '#BFDBFE',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  lockBannerTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1D4ED8',
    letterSpacing: 0.6,
  },
  lockBannerText: { fontSize: 12, color: '#1E3A8A', marginTop: 2 },
  summaryStrip: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  summaryCell: { flex: 1, alignItems: 'center' },
  summaryNum: { fontSize: 18, fontWeight: '800', color: '#0F766E' },
  summaryCap: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 2 },
  summaryDivider: { width: 1, height: 26, backgroundColor: '#E2E8F0' },
  searchRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 8,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  searchInputInner: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  clearSearchBtn: {
    paddingLeft: 8,
    paddingVertical: 6,
  },
  clearSearchText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#64748B',
  },
  filterChip: {
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  filterChipActive: { backgroundColor: '#0F766E' },
  filterChipText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  filterChipTextActive: { color: '#FFFFFF' },
  doneKeyboardChip: {
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#0F172A',
  },
  doneKeyboardText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  listPadding: { padding: 16, gap: 12 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardEligibleBorder: {
    borderLeftWidth: 4,
    borderLeftColor: '#0F766E',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  refCodePill: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  refCodeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#334155',
    letterSpacing: 0.5,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  cardProvider: { fontSize: 13, color: '#475569', marginTop: 3 },
  slotBarWrap: { marginTop: 12, gap: 5 },
  slotBarHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  slotBarText: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  slotBarRemaining: { fontSize: 11, fontWeight: '700', color: '#0F766E' },
  slotTrack: {
    height: 7,
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
    overflow: 'hidden',
  },
  slotFill: { height: '100%', borderRadius: 999 },
  verifiedTag: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F766E',
    marginTop: 4,
  },
  lifecycleBox: {
    flexDirection: 'row',
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 6,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  lifecycleItem: { flex: 1, alignItems: 'center' },
  lifecycleTop: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    justifyContent: 'center',
    position: 'relative',
  },
  lifecycleDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#CBD5E1',
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  lifecycleDotText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  lifecycleLine: {
    position: 'absolute',
    left: '50%',
    right: '-50%',
    height: 3,
    backgroundColor: '#CBD5E1',
    zIndex: 1,
  },
  lifecycleLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 5,
    textAlign: 'center',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  deadlineText: { fontSize: 12, color: '#64748B', fontWeight: '500' },
  ctaLink: { fontSize: 13, fontWeight: '700', color: '#0F766E' },
  remarkBox: {
    marginTop: 12,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#0F766E',
  },
  remarkLabel: { fontSize: 11, fontWeight: '700', color: '#475569' },
  remarkText: { fontSize: 13, color: '#1E293B', marginTop: 2 },
  policyNoteCard: {
    backgroundColor: '#F0FDFA',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  policyNoteTitle: { fontSize: 13, fontWeight: '800', color: '#0F766E' },
  policyNoteBody: { fontSize: 12, color: '#115E59', marginTop: 2, lineHeight: 18 },
  emptyBox: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#334155', marginBottom: 4 },
  mutedText: { fontSize: 13, color: '#64748B', textAlign: 'center' },
  mutedSmall: { fontSize: 12, color: '#64748B', marginTop: 2 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
    paddingTop: 10,
    paddingBottom: Platform.OS === 'android' ? 48 : 28,
    elevation: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
    position: 'relative',
  },
  tabText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  tabTextActive: { color: '#0F766E', fontWeight: '800' },
  tabIndicator: {
    position: 'absolute',
    top: -10,
    width: '62%',
    height: 3,
    backgroundColor: '#0F766E',
    borderRadius: 2,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  backBtn: { fontSize: 15, fontWeight: '700', color: '#0F766E' },
  modalHeaderTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  modalBody: {
    padding: 18,
    paddingBottom: Platform.OS === 'android' ? 56 : 36,
    gap: 16,
  },
  detailHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderTopWidth: 4,
    borderTopColor: '#0F766E',
    gap: 12,
  },
  detailTitle: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  detailSub: { fontSize: 13, color: '#475569', marginTop: -6 },
  statsRow: { flexDirection: 'row', gap: 10 },
  statBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  statValue: { fontSize: 14, fontWeight: '800', color: '#0F766E' },
  statLabel: { fontSize: 11, color: '#64748B', marginTop: 2 },
  sectionBlock: { gap: 8 },
  readinessHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionHeading: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  readinessPct: { fontSize: 13, fontWeight: '800', color: '#0F766E' },
  bodyText: { fontSize: 14, color: '#334155', lineHeight: 20 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  checkRowChecked: {
    backgroundColor: '#F0FDFA',
    borderColor: '#99F6E4',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  checkmark: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  checkLabel: { flex: 1, fontSize: 14, color: '#1E293B', fontWeight: '500' },
  checkLabelDone: { textDecorationLine: 'line-through', color: '#0F766E' },
  auditBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    gap: 10,
  },
  auditTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 2 },
  auditRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  auditIcon: { fontSize: 15, fontWeight: '800', marginTop: 1 },
  auditCheckLabel: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  auditCheckDetail: { fontSize: 12, marginTop: 1 },
  authContainer: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 22,
    gap: 10,
  },
  authOfficeLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0F766E',
    textAlign: 'center',
    letterSpacing: 0.8,
    marginTop: 4,
  },
  authBrand: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  authTagline: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
    marginBottom: 4,
  },
  stepCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingBottom: 18,
  },
  stepCardHeader: {
    backgroundColor: '#0F766E',
    paddingHorizontal: 18,
    paddingVertical: 14,
    marginBottom: 12,
  },
  stepCardHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  stepCardHeaderSub: {
    fontSize: 12,
    color: '#CCFBF1',
    marginTop: 2,
  },
  progressTrackRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  progressSegment: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  progressSegmentActive: { backgroundColor: '#0F766E' },
  stepFields: {
    gap: 8,
    paddingHorizontal: 18,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 4,
  },
  rowGap: { flexDirection: 'row', gap: 8 },
  dropdownTrigger: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dropdownTriggerText: { fontSize: 14, color: '#0F172A', fontWeight: '500' },
  dropdownChevron: { fontSize: 13, color: '#64748B' },
  dropdownBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 28,
  },
  dropdownMenu: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  dropdownMenuTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#475569',
    paddingHorizontal: 8,
    paddingBottom: 6,
  },
  dropdownOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  dropdownOptionSelected: { backgroundColor: '#F0FDFA' },
  dropdownOptionText: { fontSize: 15, color: '#1E293B', fontWeight: '600' },
  dropdownOptionTextSelected: { color: '#0F766E', fontWeight: '700' },
  dropdownCheck: { fontSize: 15, fontWeight: '800', color: '#0F766E' },
  calendarBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    padding: 20,
  },
  calendarCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  calendarHeader: {
    backgroundColor: '#0F766E',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  calendarHeaderTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  calendarHeaderSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#CCFBF1',
    marginTop: 2,
  },
  calendarNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  calendarArrowBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarArrowText: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 22,
  },
  calendarPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  calendarSelectorPill: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  calendarSelectorPillActive: {
    backgroundColor: '#0F766E',
    borderColor: '#0F766E',
  },
  calendarSelectorPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F766E',
  },
  calendarSelectorPillTextActive: {
    color: '#FFFFFF',
  },
  calendarWeekRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 4,
  },
  calendarWeekText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  calendarDayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  calendarDayCellSelected: {
    backgroundColor: '#0F766E',
  },
  calendarDayCellDisabled: {
    opacity: 0.3,
  },
  calendarDayText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  calendarDayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  calendarDayTextDisabled: {
    color: '#94A3B8',
  },
  calendarYearScroll: {
    maxHeight: 240,
  },
  calendarSubGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 12,
    gap: 8,
    justifyContent: 'space-between',
  },
  calendarGridChip: {
    width: '30.5%',
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  calendarGridChipSelected: {
    backgroundColor: '#0F766E',
    borderColor: '#0F766E',
  },
  calendarGridChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  calendarGridChipTextSelected: {
    color: '#FFFFFF',
  },
  calendarFooterRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  calendarCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  calendarCancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  navBtnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  secondaryBtn: {
    backgroundColor: '#E2E8F0',
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: '#334155', fontSize: 14, fontWeight: '700' },
  profileBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  profileRegistryTag: {
    fontSize: 9,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  profileAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#0F766E',
    borderWidth: 2,
    borderColor: '#FBBF24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  profileStatusBox: {
    borderRadius: 10,
    padding: 11,
    borderWidth: 1,
    marginTop: 12,
  },
  profileStatusTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  profileStatusDesc: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginTop: 10,
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0F172A',
  },
  inputReadonly: {
    backgroundColor: '#F1F5F9',
    color: '#64748B',
  },
  primaryBtn: {
    backgroundColor: '#0F766E',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
  },
  primaryBtnDisabled: { backgroundColor: '#94A3B8' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  switchAuthBtn: { alignItems: 'center', marginTop: 6 },
  switchAuthText: { color: '#0F766E', fontSize: 14, fontWeight: '700' },
  privacyFooterNote: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 16,
  },
  logoutBtn: {
    backgroundColor: '#FEE2E2',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  logoutBtnText: { color: '#991B1B', fontSize: 15, fontWeight: '700' },
});