from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import easyocr
import cv2
import numpy as np
import re
import base64
import os

app = Flask(__name__, static_folder='.')
CORS(app)

# Initialize EasyOCR reader (loaded once at startup)
print("Loading EasyOCR model (first time may download ~100MB)...")
reader = easyocr.Reader(['en'], gpu=False)
print("EasyOCR model loaded successfully!")


def preprocess_image(image):
    """Fast preprocessing with OpenCV for better OCR accuracy."""
    # Resize to max 1000px width for better quality
    h, w = image.shape[:2]
    if w > 1000:
        scale = 1000 / w
        image = cv2.resize(image, (1000, int(h * scale)), interpolation=cv2.INTER_AREA)
    elif w < 600:
        # Upscale small images
        scale = 600 / w
        image = cv2.resize(image, (600, int(h * scale)), interpolation=cv2.INTER_CUBIC)

    # Convert to grayscale
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    # CLAHE for better contrast
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray)
    
    # Denoise
    denoised = cv2.fastNlMeansDenoising(enhanced, None, 10, 7, 21)
    
    # Sharpen text
    kernel = np.array([[-1,-1,-1], [-1,9,-1], [-1,-1,-1]])
    sharpened = cv2.filter2D(denoised, -1, kernel)

    return sharpened


def fix_ocr_chars(text):
    """Fix common OCR misreads for digits."""
    replacements = {
        ']': '3', '[': '1', 'O': '0', 'o': '0',
        'l': '1', 'I': '1', '|': '1', 'S': '5',
        's': '5', 'B': '8', 'b': '6', 'G': '6',
        'g': '9', 'Z': '2', 'z': '2', 'T': '7',
        'q': '9', 'D': '0', 'C': '0',
        '}': '3', '{': '1', '!': '1', 'e': '6',
        'A': '4', 'a': '4', 'h': '6', 'n': '0',
        ')': '3', '(': '0', '#': '8', '@': '0',
        'E': '6', 'F': '7', 'f': '7', 'J': '3',
        'L': '1', 'P': '9', 'R': '8', 'U': '0',
        'V': '0', 'W': '0', 'X': '8', 'Y': '4',
    }
    result = ''
    for ch in text:
        result += replacements.get(ch, ch)
    return result


def extract_digits_from_chunk(text):
    """Aggressively extract digits from a text chunk using OCR char fixing."""
    fixed = fix_ocr_chars(text)
    # Keep only digits and spaces
    return re.sub(r'[^\d\s]', '', fixed)


def format_student_id(digits_str):
    """Given a string of 10+ digits, return only the 10-digit number (no 'ID' prefix, no spaces).
    Takes the last 10 digits (first 1-2 may be 'ID' misread as digits)."""
    digits = re.sub(r'\s+', '', digits_str)
    # Look for MFU student ID pattern: starts with 66 (year 2566 B.E.) followed by 8 digits
    match = re.search(r'(66\d{8})', digits)
    if match:
        return match.group(1)
    # Fallback to original logic
    if len(digits) >= 10:
        return digits[-10:]  # e.g. "6631502023"
    elif len(digits) >= 9:
        return digits[-9:]
    return None


def extract_student_info(image):
    """Run EasyOCR on the image and extract Student ID + Name."""
    # Preprocess for better accuracy + resize for speed
    processed = preprocess_image(image)

    # --- Single OCR pass on preprocessed image ---
    results = reader.readtext(processed, detail=1)

    # Collect all raw text segments
    all_raw = [r[1] for r in results]
    full_text = " ".join(all_raw)
    print(f"[OCR] Detected text: {full_text}")

    student_id = None
    student_name = None

    # ---------- Extract Student ID ----------
    # The actual format is: ID663 150 2028 (ID + 3digits + 3digits + 4digits)
    # OCR commonly garbles this into things like:
    #   1066} !S0 2028, [0e6] 150 20z], [dC6 } I50 2031, etc.

    # Strategy 1: Direct regex match for ID + digits in original text
    id_match = re.search(r'[Il1\[|]?[Dd]\s*\d[\d\s]{5,12}', full_text)
    if id_match:
        raw = id_match.group()
        cleaned = re.sub(r'^[Il1\[|]?[Dd]\s*', '', raw)  # strip "ID" prefix
        cleaned = re.sub(r'[^\d]', '', cleaned)  # keep only digits
        if len(cleaned) >= 9:
            student_id = cleaned[-10:] if len(cleaned) >= 10 else cleaned
            print(f"[OCR] Strategy 1 - Student ID: {student_id}")

    # Strategy 2: Look for 3-group pattern in full text after aggressive char fixing
    if not student_id:
        fixed_full = extract_digits_from_chunk(full_text)
        fixed_full = re.sub(r'\s+', ' ', fixed_full).strip()
        print(f"[OCR] Fixed digits: {fixed_full}")
        # Match 4-5 digits (ID prefix + first group), 3 digits, 3-4 digits
        m = re.search(r'(\d{4,5})\s+(\d{2,3})\s+(\d{3,4})', fixed_full)
        if m:
            all_digits = m.group(1) + m.group(2) + m.group(3)
            result = format_student_id(all_digits)
            if result:
                student_id = result
                print(f"[OCR] Strategy 2 - Student ID: {student_id}")

    # Strategy 3: Per-segment search after char fixing
    if not student_id:
        for segment in all_raw:
            fixed_seg = extract_digits_from_chunk(segment)
            fixed_seg = re.sub(r'\s+', ' ', fixed_seg).strip()
            # Look for any cluster of 9-12 digits (with possible spaces)
            m = re.search(r'(\d[\d\s]{8,14}\d)', fixed_seg)
            if m:
                digits = re.sub(r'\s', '', m.group(1))
                if 9 <= len(digits) <= 13:
                    result = format_student_id(digits)
                    if result:
                        student_id = result
                        print(f"[OCR] Strategy 3 - Student ID: {student_id}")
                        break

    # Strategy 4: Find any 4-digit year-like number (20XX) and look for
    # preceding digit groups to reconstruct the ID
    if not student_id:
        fixed_full = extract_digits_from_chunk(full_text)
        # Find all digit groups
        digit_groups = re.findall(r'\d+', fixed_full)
        for i, group in enumerate(digit_groups):
            # Look for a 4-digit group starting with 20 (year-like)
            if len(group) >= 4 and group[:2] == '20':
                year_part = group[:4]
                # Collect preceding digit groups to form the full ID
                preceding = ''.join(digit_groups[max(0, i-3):i]) + year_part
                if len(preceding) >= 10:
                    result = format_student_id(preceding)
                    if result:
                        student_id = result
                        print(f"[OCR] Strategy 4 - Student ID: {student_id}")
                        break

    # ---------- Extract Name ----------
    # Pattern: 2+ consecutive ALL-CAPS words (each 2+ letters)
    name_candidates = re.findall(r'\b([A-Z]{2,}(?:\s+[A-Z]{2,}){1,})\b', full_text)

    ignore_labels = [
        'MAE FAH', 'LUANG UNIVERSITY', 'STUDENT IDENTITY',
        'IDENTITY CARD', 'STUDENT CARD', 'FACULTY OF',
        'DATE OF', 'EXPIRY DATE', 'SCHOOL OF', 'ISSUED BY',
        'VALID UNTIL', 'CHIANG RAI', 'ID CARD', 'STUDENT ID',
        'INFORMATION TECHNOLOGY', 'COMPUTER SCIENCE', 'ENGINEERING',
        'BUSINESS ADMINISTRATION', 'SCIENCE', 'ARTS', 'NAME',
        'DATE', 'YEAR', 'LEVEL'
    ]

    for candidate in name_candidates:
        is_label = any(label in candidate for label in ignore_labels)
        # Ensure name has at least 2 words and each word is at least 3 characters
        words = candidate.split()
        valid_name = len(words) >= 2 and all(len(w) >= 3 for w in words)
        if not is_label and valid_name and len(candidate) >= 6:
            student_name = candidate.strip()
            print(f"[OCR] Name: {student_name}")
            break
    
    # If no name found with strict criteria, try more lenient approach
    if not student_name:
        for candidate in name_candidates:
            is_label = any(label in candidate for label in ignore_labels)
            if not is_label and len(candidate) >= 5:
                student_name = candidate.strip()
                print(f"[OCR] Name (lenient): {student_name}")
                break

    return student_id, student_name


@app.route('/')
def serve_index():
    return send_from_directory('.', 'index.html')


@app.route('/<path:filename>')
def serve_static(filename):
    return send_from_directory('.', filename)


@app.route('/ocr', methods=['POST'])
def ocr_endpoint():
    """Receive a base64 image, run OCR, return student ID and name."""
    try:
        data = request.get_json()
        if not data or 'image' not in data:
            return jsonify({'error': 'No image provided'}), 400

        # Decode base64 image
        image_data = data['image']
        # Remove data URL prefix if present (e.g. "data:image/png;base64,")
        if ',' in image_data:
            image_data = image_data.split(',')[1]

        img_bytes = base64.b64decode(image_data)
        nparr = np.frombuffer(img_bytes, np.uint8)
        image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

        if image is None:
            return jsonify({'error': 'Could not decode image'}), 400

        # Extract student info
        student_id, student_name = extract_student_info(image)
        
        # Validate extracted data
        if not student_id:
            print("[OCR] Failed to extract student ID")
            return jsonify({
                'success': False,
                'error': 'Could not detect student ID',
                'studentId': None,
                'studentName': student_name
            })
        
        if not student_name:
            print("[OCR] Failed to extract student name")
            return jsonify({
                'success': False,
                'error': 'Could not detect student name',
                'studentId': student_id,
                'studentName': None
            })
        
        # Validate student ID format (should be 10 digits starting with 66)
        if not re.match(r'^66\d{8}$', student_id):
            print(f"[OCR] Invalid student ID format: {student_id}")
            return jsonify({
                'success': False,
                'error': 'Invalid student ID format',
                'studentId': student_id,
                'studentName': student_name
            })
        
        print(f"[SUCCESS] Student ID: {student_id}, Name: {student_name}")
        return jsonify({
            'success': True,
            'studentId': student_id,
            'studentName': student_name
        })

    except Exception as e:
        print(f"[ERROR] {e}")
        return jsonify({'error': str(e)}), 500


if __name__ == '__main__':
    print("Starting OCR server at http://localhost:5000")
    app.run(host='0.0.0.0', port=5000, debug=False)
