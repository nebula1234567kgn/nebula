ALTER TABLE draw_results
  ADD COLUMN IF NOT EXISTS winner_name text NOT NULL DEFAULT '';

-- Seed 120 realistic winner records for daily 10-winner rotation (idempotent).
INSERT INTO draw_results (id, title, draw_date, winning_number, winner_name, prize_label, details, is_published, published_by)
SELECT
  ('30000000-0000-4000-8000-' || lpad(to_hex(n + 1), 12, '0'))::uuid,
  (ARRAY['Daily Bumper', 'VVIP', 'Diwali Bumper', 'VIP', 'Festival Bumper'])[(n % 5) + 1],
  CURRENT_DATE - ((n / 10) * interval '1 day'),
  (ARRAY['KL', 'AB', 'A', 'B', 'K'])[(n % 5) + 1] || '-' || (100000 + ((n * 7919 + 3469) % 900000))::text,
  (ARRAY[
    'Aarav Nair', 'Ananya Menon', 'Rohan Pillai', 'Sneha Kurian', 'Vikram Nambiar',
    'Priya Varma', 'Karthik Iyer', 'Meera Krishnan', 'Arjun Das', 'Divya Thomas',
    'Siddharth Rao', 'Kavya Sharma', 'Nikhil Varghese', 'Lakshmi Subramanian', 'Aditya Verma',
    'Nandini Joshi', 'Rahul Menon', 'Pooja Patel', 'Suresh Babu', 'Deepa George',
    'Manoj Kumar', 'Aishwarya Shenoy', 'Pranav Hegde', 'Swathi Bhat', 'Vishnu Prasad',
    'Gauri Kulkarni', 'Harishankar Nair', 'Reshma Mathew', 'Akash Deshmukh', 'Bhavna Reddy',
    'Sanjay Gupta', 'Anjali Singh', 'Rakesh Yadav', 'Shruti Chatterjee', 'Gaurav Mehta',
    'Neha Kapoor', 'Varun Malhotra', 'Kritika Bose', 'Abhishek Tiwari', 'Pallavi Mishra',
    'Kiran Gowda', 'Soumya Shetty', 'Naveen Kumar', 'Rashmi Kamath', 'Tejas Pai',
    'Vidya Murthy', 'Chaitanya Kulkarni', 'Snehal Patil', 'Omkar Sawant', 'Tanvi Joshi',
    'Devendra Chauhan', 'Ishita Banerjee', 'Saurabh Sen', 'Monika Dutta', 'Rishi Mukherjee',
    'Komal Agarwal', 'Tarun Bansal', 'Preeti Saxena', 'Mohit Jain', 'Ritu Malhotra',
    'Yashwant Solanki', 'Payal Rathore', 'Harshvardhan Parmar', 'Nidhi Trivedi', 'Kunal Shah',
    'Bhumi Desai', 'Pratik Patel', 'Kinjal Mehta', 'Dhruv Parikh', 'Hiral Bhatt',
    'Arvind Swamy', 'Janani Sundaram', 'Bala Subramanian', 'Revathi Natarajan', 'Senthil Kumar',
    'Kalyani Venkatesh', 'Murali Krishnan', 'Padma Narayanan', 'Ganeshan Iyer', 'Saraswathi Raman',
    'Rajeshwari Naidu', 'Venkat Rao', 'Srinivasulu Reddy', 'Anitha Chowdary', 'Prakash Raju',
    'Madhavi Latha', 'Kishore Babu', 'Sailaja Devi', 'Satish Varma', 'Uma Maheshwari',
    'Faisal Khan', 'Zoya Begum', 'Imran Siddiqui', 'Amina Sheikh', 'Salman Ansari',
    'Farah Qureshi', 'Tariq Mahmood', 'Nadia Hussain', 'Javed Akhtar', 'Shabnam Mirza',
    'Gurpreet Singh', 'Harpreet Kaur', 'Manpreet Gill', 'Simranjeet Sandhu', 'Jaspreet Sidhu',
    'Navjot Dhillon', 'Amandeep Brar', 'Sukhwinder Grewal', 'Balwinder Virk', 'Kuldeep Bajwa',
    'Bikramjit Sohal', 'Taranjit Kang', 'Rohan Malhotra', 'Devika Nair', 'Sreejith Warrier',
    'Athira Panicker', 'Gokul Menon', 'Parvathy Unni', 'Midhun Mohan', 'Sruthy Chandran'
  ])[n + 1],
  (ARRAY['1st Prize · ₹1 Crore', '2nd Prize · ₹50 Lakhs', '3rd Prize · ₹25 Lakhs', '4th Prize · ₹12 Lakhs', '5th Prize · ₹8 Lakhs', 'Consolation · ₹1 Lakh'])[(n % 6) + 1],
  'Verified draw winner.',
  true,
  'system-rotation'
FROM generate_series(0, 119) AS n
ON CONFLICT (id) DO NOTHING;

INSERT INTO app_schema_migrations(name) VALUES ('020_winner_names') ON CONFLICT(name) DO NOTHING;
