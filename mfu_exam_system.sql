-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Mar 18, 2026 at 02:41 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.0.30

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `mfu_exam_system`
--

-- --------------------------------------------------------

--
-- Table structure for table `access_tokens`
--

CREATE TABLE `access_tokens` (
  `id` int(11) NOT NULL,
  `token` varchar(255) NOT NULL,
  `ipv4` varchar(45) NOT NULL,
  `expires_at` datetime NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `courses`
--

CREATE TABLE `courses` (
  `id` int(11) NOT NULL,
  `lecturer_id` int(11) NOT NULL,
  `course_code` varchar(20) NOT NULL,
  `course_name` varchar(200) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `courses`
--

INSERT INTO `courses` (`id`, `lecturer_id`, `course_code`, `course_name`, `created_at`, `updated_at`) VALUES
(3, 1, '1504203', 'Blockchain and Smart Contract Application', '2025-12-11 05:48:36', '2025-12-11 05:48:36'),
(4, 1, '1504206', 'Cyber Security', '2025-12-11 05:49:28', '2025-12-11 05:49:28');

-- --------------------------------------------------------

--
-- Table structure for table `exam_results`
--

CREATE TABLE `exam_results` (
  `id` int(11) NOT NULL,
  `student_id` varchar(50) NOT NULL,
  `first_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) DEFAULT NULL,
  `course_id` int(11) NOT NULL,
  `score` int(11) NOT NULL,
  `total_questions` int(11) NOT NULL,
  `camera_warnings` int(11) DEFAULT 0,
  `tab_violations` int(11) DEFAULT 0,
  `is_terminated` tinyint(1) DEFAULT 0,
  `flagged_questions` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`flagged_questions`)),
  `folder_path` varchar(500) DEFAULT NULL,
  `answers` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`answers`)),
  `submitted_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `exam_results`
--

INSERT INTO `exam_results` (`id`, `student_id`, `first_name`, `last_name`, `course_id`, `score`, `total_questions`, `camera_warnings`, `tab_violations`, `is_terminated`, `flagged_questions`, `folder_path`, `answers`, `submitted_at`) VALUES
(16, '6631502028', 'SWAN HTET', '-', 4, 0, 3, 3, 3, 1, '[]', 'uploads/6631502028', '{\"q6\":\"Check if the page design looks professional\"}', '2025-12-12 10:15:17'),
(18, 'anonymous', NULL, NULL, 4, 0, 3, 1, 0, 0, '[]', 'uploads/6631502023', '{\"q7\":\"True\",\"q6\":\"Check if the page design looks professional\",\"q5\":[\"Enabling two-factor authentication (2FA) on important accounts\"]}', '2026-01-24 08:00:55');

-- --------------------------------------------------------

--
-- Table structure for table `exam_settings`
--

CREATE TABLE `exam_settings` (
  `id` int(11) NOT NULL,
  `course_id` int(11) NOT NULL,
  `setting_name` varchar(50) NOT NULL,
  `setting_value` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `exam_settings`
--

INSERT INTO `exam_settings` (`id`, `course_id`, `setting_name`, `setting_value`, `created_at`, `updated_at`) VALUES
(7, 3, 'cursor_boundary', 'true', '2025-12-11 05:48:36', '2026-01-22 08:14:21'),
(8, 3, 'camera_warning_count', '3', '2025-12-11 05:48:36', '2025-12-11 05:49:01'),
(9, 3, 'tab_switching_count', '5', '2025-12-11 05:48:36', '2026-01-22 08:12:36'),
(13, 4, 'cursor_boundary', 'false', '2025-12-11 05:49:28', '2026-01-22 08:14:11'),
(14, 4, 'camera_warning_count', '5', '2025-12-11 05:49:28', '2026-01-22 08:12:28'),
(15, 4, 'tab_switching_count', '3', '2025-12-11 05:49:28', '2026-01-22 08:12:41');

-- --------------------------------------------------------

--
-- Table structure for table `lecturers`
--

CREATE TABLE `lecturers` (
  `id` int(11) NOT NULL,
  `lecturer_id` varchar(50) NOT NULL,
  `email` varchar(100) NOT NULL,
  `password` varchar(255) NOT NULL,
  `name` varchar(100) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `lecturers`
--

INSERT INTO `lecturers` (`id`, `lecturer_id`, `email`, `password`, `name`, `created_at`, `updated_at`) VALUES
(1, 'LEC001', 'lecturer@mfu.ac.th', '$2b$10$YJWMRiw61tz72VfmNxu1TeSVVFjHQf4nhBcA4uoNjqSW0A2Zj01YG', 'Test Lecturer', '2025-12-11 05:47:35', '2025-12-11 05:47:35');

-- --------------------------------------------------------

--
-- Table structure for table `questions`
--

CREATE TABLE `questions` (
  `id` int(11) NOT NULL,
  `course_id` int(11) NOT NULL,
  `question_type` enum('multiple_choice','single_choice','true_false') NOT NULL,
  `question_text` text NOT NULL,
  `options` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`options`)),
  `correct_answer` varchar(255) NOT NULL,
  `points` int(11) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `questions`
--

INSERT INTO `questions` (`id`, `course_id`, `question_type`, `question_text`, `options`, `correct_answer`, `points`, `created_at`, `updated_at`) VALUES
(5, 4, 'multiple_choice', 'Which of the following are examples of good cybersecurity practices for personal accounts?', '[\"Using the same strong password for all websites so it’s easy to remember\",\"Enabling two-factor authentication (2FA) on important accounts\",\"Checking the sender’s email address carefully before clicking links\",\"Sharing your password with close friends so they can help if you forget it\"]', '[\"on\",\"Enabling two-factor authentication (2FA) on important accounts\",\"Checking the sender’s email address carefully before clicking links\"]', 3, '2025-12-11 06:36:59', '2025-12-11 06:36:59'),
(6, 4, 'single_choice', 'Which of the following is the safest way to verify that a website asking for your password is legitimate?', '[\"Check if the page design looks professional\",\"Click the link from an email and log in directly\",\"Check the URL carefully (domain name and HTTPS) before entering your password\",\"Enter your password first and see if it works\"]', 'Check the URL carefully (domain name and HTTPS) before entering your password', 1, '2025-12-11 06:36:59', '2025-12-11 06:36:59'),
(7, 4, 'true_false', 'Using the same password for all of your online accounts is a secure practice if the password is very strong.', '[\"True\",\"False\"]', 'False', 1, '2025-12-11 06:36:59', '2025-12-11 06:36:59');

-- --------------------------------------------------------

--
-- Table structure for table `students`
--

CREATE TABLE `students` (
  `id` int(11) NOT NULL,
  `course_id` int(11) NOT NULL,
  `student_id` varchar(50) NOT NULL,
  `student_name` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `students`
--

INSERT INTO `students` (`id`, `course_id`, `student_id`, `student_name`, `created_at`) VALUES
(1, 4, '6631502023', 'ARKAR PYAE PHYO', '2026-01-24 08:00:11'),
(2, 4, '6631502025', 'HTAY HTAY THWE', '2026-01-24 08:00:11'),
(3, 4, '6631502026', 'MIN LAWE KHANT NYEIN', '2026-01-24 08:00:11'),
(4, 4, '6631502028', 'SWAN HTET', '2026-01-24 08:00:11'),
(5, 4, '6631502055', 'AUNG MYINT MYAT', '2026-01-24 08:00:11'),
(6, 4, '6631502056', 'HLA MIN MYAT HTOO', '2026-01-24 08:00:11'),
(7, 4, '6631502057', 'THET WAI WAI HTUN', '2026-01-24 08:00:11'),
(8, 4, '6631501135', 'MIN MAUNG MAUNG -', '2026-01-24 08:35:04'),
(12, 4, '6631502004', 'YANAPHOL WARAPHAT', '2026-02-05 05:43:59'),
(13, 4, '6631502011', 'PHONGPAPHAT SUWANNAPHUECH', '2026-02-05 05:45:23'),
(14, 4, '6631502001', 'Mr. Kawin  Gowan', '2026-02-17 03:48:03'),
(15, 4, '6631502002', 'Miss Kesinee  Siriyotha', '2026-02-17 03:48:03'),
(16, 4, '6631502003', 'Mr. Chareef  Hadeemor', '2026-02-17 03:48:03'),
(17, 4, '6631502005', 'Mr. Noppawit   Changkaewmanee', '2026-02-17 03:48:03'),
(18, 4, '6631502006', 'Mr. Natthawat  Kintub', '2026-02-17 03:48:03'),
(19, 4, '6631502007', 'Mr. Tamse  Mache', '2026-02-17 03:48:03'),
(20, 4, '6631502008', 'Mr. Tana  Sukin', '2026-02-17 03:48:03'),
(21, 4, '6631502009', 'Miss Thanyaporn  Subna', '2026-02-17 03:48:03'),
(22, 4, '6631502010', 'Mr. Nanthipat  Thongluan', '2026-02-17 03:48:03'),
(23, 4, '6631502012', 'Miss Pottharut  Ajchariyapradit', '2026-02-17 03:48:03'),
(24, 4, '6631502013', 'Mr. Prottapun  Kumnerd', '2026-02-17 03:48:03'),
(25, 4, '6631502014', 'Miss Phatchariya  Amonsrisatja', '2026-02-17 03:48:03'),
(26, 4, '6631502015', 'Miss Natticha  Sukhawat', '2026-02-17 03:48:03'),
(27, 4, '6631502016', 'Miss Wajirakorn  Singrueang', '2026-02-17 03:48:03'),
(28, 4, '6631502017', 'Mr. Worachet   Thapsuri', '2026-02-17 03:48:03'),
(29, 4, '6631502018', 'Miss Vichayaphorn  Suwannachuen', '2026-02-17 03:48:03'),
(30, 4, '6631502019', 'Mr. Weerapat  Wongleakpai', '2026-02-17 03:48:03'),
(31, 4, '6631502020', 'Mr. Suphajak  Banlue', '2026-02-17 03:48:03'),
(32, 4, '6631502021', 'Miss Supapon  Khammai', '2026-02-17 03:48:03'),
(33, 4, '6631502022', 'Mr. Neungduew  Viliyapong', '2026-02-17 03:48:03'),
(34, 4, '6631502027', 'Miss Moe Mya Myintzu', '2026-02-17 03:48:03'),
(35, 4, '6631502029', 'Mr. Chanenkit  Udkhamaiy', '2026-02-17 03:48:03'),
(36, 4, '6631502032', 'Mr. Poramin   Srisombat', '2026-02-17 03:48:03'),
(37, 4, '6631502033', 'Mr. Punnawut  Anankun', '2026-02-17 03:48:03'),
(38, 4, '6631502034', 'Miss Patteera  Muntawee', '2026-02-17 03:48:03'),
(39, 4, '6631502035', 'Mr. Kanatip   Joritthiyo', '2026-02-17 03:48:03'),
(40, 4, '6631502036', 'Mr. Nattakit  Phaisanwatchalakoson', '2026-02-17 03:48:03'),
(41, 4, '6631502037', 'Mr. Natchanon   Ariyakulthorn', '2026-02-17 03:48:03'),
(42, 4, '6631502038', 'Mr. Tanapong  Likitcharoenpong', '2026-02-17 03:48:03'),
(43, 4, '6631502039', 'Mr. Tanat  Abdoraman', '2026-02-17 03:48:03'),
(44, 4, '6631502040', 'Mr. Piyakon  Tongon', '2026-02-17 03:48:03');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `access_tokens`
--
ALTER TABLE `access_tokens`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `token` (`token`),
  ADD KEY `idx_access_tokens_expires_at` (`expires_at`);

--
-- Indexes for table `courses`
--
ALTER TABLE `courses`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_lecturer_course` (`lecturer_id`,`course_code`);

--
-- Indexes for table `exam_results`
--
ALTER TABLE `exam_results`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_student_course_exam` (`student_id`,`course_id`),
  ADD KEY `course_id` (`course_id`);

--
-- Indexes for table `exam_settings`
--
ALTER TABLE `exam_settings`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_course_setting` (`course_id`,`setting_name`);

--
-- Indexes for table `lecturers`
--
ALTER TABLE `lecturers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `lecturer_id` (`lecturer_id`),
  ADD UNIQUE KEY `email` (`email`);

--
-- Indexes for table `questions`
--
ALTER TABLE `questions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `course_id` (`course_id`);

--
-- Indexes for table `students`
--
ALTER TABLE `students`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_course_student` (`course_id`,`student_id`),
  ADD KEY `idx_course_students_course` (`course_id`),
  ADD KEY `idx_course_students_student` (`student_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `access_tokens`
--
ALTER TABLE `access_tokens`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `courses`
--
ALTER TABLE `courses`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `exam_results`
--
ALTER TABLE `exam_results`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=46;

--
-- AUTO_INCREMENT for table `exam_settings`
--
ALTER TABLE `exam_settings`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=43;

--
-- AUTO_INCREMENT for table `lecturers`
--
ALTER TABLE `lecturers`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `questions`
--
ALTER TABLE `questions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

--
-- AUTO_INCREMENT for table `students`
--
ALTER TABLE `students`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=45;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `courses`
--
ALTER TABLE `courses`
  ADD CONSTRAINT `courses_ibfk_1` FOREIGN KEY (`lecturer_id`) REFERENCES `lecturers` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `exam_results`
--
ALTER TABLE `exam_results`
  ADD CONSTRAINT `exam_results_ibfk_1` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `exam_settings`
--
ALTER TABLE `exam_settings`
  ADD CONSTRAINT `exam_settings_ibfk_1` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `questions`
--
ALTER TABLE `questions`
  ADD CONSTRAINT `questions_ibfk_1` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `students`
--
ALTER TABLE `students`
  ADD CONSTRAINT `students_ibfk_1` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
