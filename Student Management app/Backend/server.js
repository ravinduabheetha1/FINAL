const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const multer = require('multer');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'edumanager-secret-key-2024';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// File upload configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'uploads/';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const cleanName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    cb(null, uniqueSuffix + '-' + cleanName);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'video/mp4',
    'video/mpeg',
    'video/quicktime',
    'application/zip',
    'application/x-rar-compressed',
    'text/plain',
    'image/jpeg',
    'image/png',
    'image/gif'
  ];
  
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Allowed: PDF, Word, PowerPoint, Video, Images, ZIP, Text files'), false);
  }
};

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB limit
  },
  fileFilter: fileFilter
});

// Serve uploaded files statically
app.use('/uploads', express.static('uploads'));

// Serve static files from Frontend folder
app.use(express.static(path.join(__dirname, "../Frontend")));

// MongoDB Connection
const connectDB = async () => {
  try {
    const MONGODB_URI = 'mongodb://127.0.0.1:27017/edumanager';
    console.log('Connecting to MongoDB...');
    
    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    
    console.log('Connected to MongoDB successfully');
    console.log('Database: edumanager');
    
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

// MongoDB Schemas
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  name: { type: String, required: true },
  role: { type: String, enum: ['admin', 'student'], default: 'student' },
  createdAt: { type: Date, default: Date.now }
});

const studentSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  enrollmentDate: { type: Date, required: true },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  createdAt: { type: Date, default: Date.now }
});

const courseSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, required: true },
  duration: { type: Number, required: true },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  createdAt: { type: Date, default: Date.now }
});

const materialSchema = new mongoose.Schema({
  title: { type: String, required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  type: { type: String, enum: ['pdf', 'video', 'link', 'document', 'presentation', 'zip', 'image'], required: true },
  description: { type: String },
  fileLink: { type: String, required: true },
  fileName: { type: String }, // Add this
  fileSize: { type: Number }, // Add this
  uploadDate: { type: Date, default: Date.now }
});
// MongoDB Models
const User = mongoose.model('User', userSchema);
const Student = mongoose.model('Student', studentSchema);
const Course = mongoose.model('Course', courseSchema);
const Material = mongoose.model('Material', materialSchema);

// Authentication Middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ message: 'Access token required' });
  }
  
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ message: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

// Initialize Default Data
const initializeDefaultData = async () => {
  try {
    console.log('\nInitializing default data...');
    
    // Create admin user
    const adminUsername = 'ravindu';
    const adminPassword = '07132';
    const adminName = 'Ravindu Admin';
    
    await User.deleteOne({ username: adminUsername, role: 'admin' });
    
    const hashedPassword = await bcrypt.hash(adminPassword, 12);
    const adminUser = new User({
      username: adminUsername,
      password: hashedPassword,
      name: adminName,
      role: 'admin'
    });
    
    await adminUser.save();
    console.log('Admin user created successfully!');
    
    // Create default courses
    const coursesCount = await Course.countDocuments();
    if (coursesCount === 0) {
      const defaultCourses = [
        {
          name: 'Web Development Bootcamp',
          description: 'Complete full-stack web development course covering HTML, CSS, JavaScript, Node.js, and MongoDB',
          duration: 6,
          status: 'active'
        },
        {
          name: 'Data Science Fundamentals',
          description: 'Introduction to data science, statistics, and machine learning using Python',
          duration: 4,
          status: 'active'
        }
      ];
      
      await Course.insertMany(defaultCourses);
      console.log('Default courses created');
    }
    
    // Create sample students
    const studentsCount = await Student.countDocuments();
    if (studentsCount === 0) {
      const courses = await Course.find().limit(2);
      
      const sampleStudents = [
        {
          name: 'John Smith',
          email: 'john.smith@student.edu',
          username: 'johnsmith',
          password: await bcrypt.hash('student123', 10),
          course: courses[0]._id,
          enrollmentDate: new Date('2024-01-15'),
          status: 'active'
        },
        {
          name: 'Emma Johnson',
          email: 'emma.johnson@student.edu',
          username: 'emmajohnson',
          password: await bcrypt.hash('student123', 10),
          course: courses[1]._id,
          enrollmentDate: new Date('2024-02-20'),
          status: 'active'
        }
      ];
      
      for (const studentData of sampleStudents) {
        const student = new Student(studentData);
        await student.save();
        
        const user = new User({
          username: studentData.username,
          password: studentData.password,
          name: studentData.name,
          role: 'student'
        });
        await user.save();
      }
      
      console.log('Sample students created');
    }
    
    // Create sample materials
    const materialsCount = await Material.countDocuments();
    if (materialsCount === 0) {
      const courses = await Course.find().limit(2);
      
      const sampleMaterials = [
        {
          title: 'Introduction to HTML & CSS',
          course: courses[0]._id,
          type: 'pdf',
          description: 'Basic concepts of web development with HTML and CSS',
          fileLink: 'https://example.com/materials/html-css-intro.pdf'
        },
        {
          title: 'JavaScript Fundamentals Video',
          course: courses[0]._id,
          type: 'video',
          description: 'Video tutorial covering JavaScript basics',
          fileLink: 'https://example.com/videos/js-fundamentals.mp4'
        }
      ];
      
      await Material.insertMany(sampleMaterials);
      console.log('Sample course materials created');
    }
    
    console.log('Default data initialization complete!');
  } catch (error) {
    console.error('Error initializing default data:', error);
  }
};

// ==================== PUBLIC ROUTES ====================

// Health check
app.get('/api/health', async (req, res) => {
  try {
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      message: 'EduManager API is running correctly'
    });
  } catch (error) {
    res.status(500).json({
      status: 'unhealthy',
      error: error.message
    });
  }
});

// Test endpoint
app.get('/api/test', (req, res) => {
  res.json({
    message: 'EduManager API is working!',
    timestamp: new Date().toISOString()
  });
});

// Authentication
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    if (!username || !password) {
      return res.status(400).json({ message: 'Username and password are required' });
    }
    
    const user = await User.findOne({ username });
    
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    
    const isPasswordValid = await bcrypt.compare(password, user.password);
    
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    
    const token = jwt.sign(
      {
        userId: user._id,
        username: user.username,
        role: user.role,
        name: user.name
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    
    res.json({
      token,
      user: {
        id: user._id,
        username: user.username,
        name: user.name,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error during authentication' });
  }
});

// Get student data by username (for student portal)
app.get('/api/student/data/:username', async (req, res) => {
  try {
    const { username } = req.params;
    
    const student = await Student.findOne({ username })
      .populate('course')
      .select('-password');
    
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }
    
    // Get materials for student's course
    const materials = await Material.find({ course: student.course._id })
      .populate('course', 'name')
      .sort({ uploadDate: -1 });
    
    res.json({
      student: {
        _id: student._id,
        name: student.name,
        email: student.email,
        username: student.username,
        course: student.course,
        enrollmentDate: student.enrollmentDate,
        status: student.status
      },
      materials: materials.map(material => ({
        _id: material._id,
        title: material.title,
        course: material.course._id,
        courseName: material.course.name,
        type: material.type,
        description: material.description,
        fileLink: material.fileLink,
        uploadDate: material.uploadDate
      }))
    });
  } catch (error) {
    console.error('Error fetching student data:', error);
    res.status(500).json({ message: 'Error fetching student data' });
  }
});

// Get all courses (for student portal dropdown)
app.get('/api/courses/public', async (req, res) => {
  try {
    const courses = await Course.find({ status: 'active' }).sort({ name: 1 });
    res.json(courses);
  } catch (error) {
    console.error('Error fetching courses:', error);
    res.status(500).json({ message: 'Error fetching courses' });
  }
});

// Get all materials (for student portal)
app.get('/api/materials/public', async (req, res) => {
  try {
    const materials = await Material.find()
      .populate('course', 'name')
      .sort({ uploadDate: -1 });
    
    const materialsWithCourseName = materials.map(material => ({
      _id: material._id,
      title: material.title,
      course: material.course._id,
      courseName: material.course.name,
      type: material.type,
      description: material.description,
      fileLink: material.fileLink,
      uploadDate: material.uploadDate
    }));
    
    res.json(materialsWithCourseName);
  } catch (error) {
    console.error('Error fetching materials:', error);
    res.status(500).json({ message: 'Error fetching materials' });
  }
});

// ==================== STUDENT PORTAL ROUTES ====================

// Get student's own data (for authenticated student)
app.get('/api/student/my-data', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ message: 'Access denied. Student role required.' });
    }
    
    const student = await Student.findOne({ username: req.user.username })
      .populate('course')
      .select('-password');
    
    if (!student) {
      return res.status(404).json({ message: 'Student profile not found' });
    }
    
    // Get materials for student's course
    const materials = await Material.find({ course: student.course._id })
      .populate('course', 'name')
      .sort({ uploadDate: -1 });
    
    res.json({
      student: {
        _id: student._id,
        name: student.name,
        email: student.email,
        username: student.username,
        course: student.course,
        enrollmentDate: student.enrollmentDate,
        status: student.status
      },
      materials: materials.map(material => ({
        _id: material._id,
        title: material.title,
        course: material.course._id,
        courseName: material.course.name,
        type: material.type,
        description: material.description,
        fileLink: material.fileLink,
        uploadDate: material.uploadDate
      }))
    });
  } catch (error) {
    console.error('Error fetching student data:', error);
    res.status(500).json({ message: 'Error fetching student data' });
  }
});

// Get student's course materials (authenticated)
app.get('/api/student/my-materials', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ message: 'Access denied. Student role required.' });
    }
    
    const student = await Student.findOne({ username: req.user.username });
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }
    
    const materials = await Material.find({ course: student.course._id })
      .populate('course', 'name')
      .sort({ uploadDate: -1 });
    
    const materialsWithCourseName = materials.map(material => ({
      _id: material._id,
      title: material.title,
      course: material.course._id,
      courseName: material.course.name,
      type: material.type,
      description: material.description,
      fileLink: material.fileLink,
      uploadDate: material.uploadDate
    }));
    
    res.json(materialsWithCourseName);
  } catch (error) {
    console.error('Error fetching student materials:', error);
    res.status(500).json({ message: 'Error fetching course materials' });
  }
});

// ==================== PROTECTED ADMIN ROUTES ====================

// Dashboard stats
app.get('/api/dashboard/stats', authenticateToken, async (req, res) => {
  try {
    const totalStudents = await Student.countDocuments({ status: 'active' });
    const activeCourses = await Course.countDocuments({ status: 'active' });
    const totalMaterials = await Material.countDocuments();
    const successRate = 87;
    
    res.json({
      totalStudents,
      activeCourses,
      totalMaterials,
      successRate
    });
  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    res.status(500).json({ message: 'Error fetching dashboard statistics' });
  }
});

// Student Routes
app.get('/api/students', authenticateToken, async (req, res) => {
  try {
    const students = await Student.find()
      .populate('course', 'name')
      .select('-password')
      .sort({ createdAt: -1 });
    
    const studentsWithCourseName = students.map(student => ({
      _id: student._id,
      name: student.name,
      email: student.email,
      username: student.username,
      course: student.course._id,
      courseName: student.course.name,
      enrollmentDate: student.enrollmentDate,
      status: student.status,
      createdAt: student.createdAt
    }));
    
    res.json(studentsWithCourseName);
  } catch (error) {
    console.error('Error fetching students:', error);
    res.status(500).json({ message: 'Error fetching students' });
  }
});

app.get('/api/students/:id', authenticateToken, async (req, res) => {
  try {
    const student = await Student.findById(req.params.id)
      .populate('course', 'name')
      .select('-password');
    
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }
    
    res.json({
      _id: student._id,
      name: student.name,
      email: student.email,
      username: student.username,
      course: student.course._id,
      courseName: student.course.name,
      enrollmentDate: student.enrollmentDate,
      status: student.status
    });
  } catch (error) {
    console.error('Error fetching student:', error);
    res.status(500).json({ message: 'Error fetching student' });
  }
});

app.post('/api/students', authenticateToken, async (req, res) => {
  try {
    const { name, email, username, password, course, enrollmentDate, status } = req.body;
    
    const existingStudent = await Student.findOne({
      $or: [{ email }, { username }]
    });
    
    if (existingStudent) {
      return res.status(400).json({
        message: 'Student with this email or username already exists'
      });
    }
    
    const courseExists = await Course.findById(course);
    if (!courseExists) {
      return res.status(400).json({ message: 'Invalid course' });
    }
    
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const student = new Student({
      name,
      email,
      username,
      password: hashedPassword,
      course,
      enrollmentDate: enrollmentDate || new Date(),
      status: status || 'active'
    });
    
    await student.save();
    
    const user = new User({
      username,
      password: hashedPassword,
      name,
      role: 'student'
    });
    await user.save();
    
    const populatedStudent = await Student.findById(student._id)
      .populate('course', 'name')
      .select('-password');
    
    res.status(201).json({
      _id: populatedStudent._id,
      name: populatedStudent.name,
      email: populatedStudent.email,
      username: populatedStudent.username,
      course: populatedStudent.course._id,
      courseName: populatedStudent.course.name,
      enrollmentDate: populatedStudent.enrollmentDate,
      status: populatedStudent.status
    });
  } catch (error) {
    console.error('Error creating student:', error);
    res.status(500).json({ message: 'Error creating student' });
  }
});

app.put('/api/students/:id', authenticateToken, async (req, res) => {
  try {
    const { name, email, username, password, course, enrollmentDate, status } = req.body;
    
    const student = await Student.findById(req.params.id);
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }
    
    const updateData = { name, email, username, course, enrollmentDate, status };
    
    if (password) {
      updateData.password = await bcrypt.hash(password, 10);
    }
    
    const updatedStudent = await Student.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    ).populate('course', 'name').select('-password');
    
    if (username !== student.username || password) {
      const userUpdate = { name, username };
      if (password) {
        userUpdate.password = await bcrypt.hash(password, 10);
      }
      await User.findOneAndUpdate({ username: student.username, role: 'student' }, userUpdate);
    }
    
    res.json(updatedStudent);
  } catch (error) {
    console.error('Error updating student:', error);
    res.status(500).json({ message: 'Error updating student' });
  }
});

app.delete('/api/students/:id', authenticateToken, async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }
    
    await User.findOneAndDelete({ username: student.username, role: 'student' });
    await Student.findByIdAndDelete(req.params.id);
    
    res.json({ message: 'Student deleted successfully' });
  } catch (error) {
    console.error('Error deleting student:', error);
    res.status(500).json({ message: 'Error deleting student' });
  }
});

// Course Routes
app.get('/api/courses', authenticateToken, async (req, res) => {
  try {
    const courses = await Course.find().sort({ createdAt: -1 });
    res.json(courses);
  } catch (error) {
    console.error('Error fetching courses:', error);
    res.status(500).json({ message: 'Error fetching courses' });
  }
});

app.get('/api/courses/:id', authenticateToken, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }
    res.json(course);
  } catch (error) {
    console.error('Error fetching course:', error);
    res.status(500).json({ message: 'Error fetching course' });
  }
});

app.post('/api/courses', authenticateToken, async (req, res) => {
  try {
    const { name, description, duration, status } = req.body;
    
    const course = new Course({
      name,
      description,
      duration,
      status: status || 'active'
    });
    
    await course.save();
    res.status(201).json(course);
  } catch (error) {
    console.error('Error creating course:', error);
    res.status(500).json({ message: 'Error creating course' });
  }
});

app.put('/api/courses/:id', authenticateToken, async (req, res) => {
  try {
    const { name, description, duration, status } = req.body;
    
    const course = await Course.findByIdAndUpdate(
      req.params.id,
      { name, description, duration, status },
      { new: true, runValidators: true }
    );
    
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }
    
    res.json(course);
  } catch (error) {
    console.error('Error updating course:', error);
    res.status(500).json({ message: 'Error updating course' });
  }
});

app.delete('/api/courses/:id', authenticateToken, async (req, res) => {
  try {
    const studentsEnrolled = await Student.countDocuments({ course: req.params.id });
    
    if (studentsEnrolled > 0) {
      return res.status(400).json({
        message: `Cannot delete course. ${studentsEnrolled} student(s) are enrolled in this course.`
      });
    }
    
    const course = await Course.findByIdAndDelete(req.params.id);
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }
    
    await Material.deleteMany({ course: req.params.id });
    
    res.json({ message: 'Course deleted successfully' });
  } catch (error) {
    console.error('Error deleting course:', error);
    res.status(500).json({ message: 'Error deleting course' });
  }
});

// Material Routes
app.get('/api/materials', authenticateToken, async (req, res) => {
  try {
    const materials = await Material.find()
      .populate('course', 'name')
      .sort({ uploadDate: -1 });
    
    const materialsWithCourseName = materials.map(material => ({
      _id: material._id,
      title: material.title,
      course: material.course._id,
      courseName: material.course.name,
      type: material.type,
      description: material.description,
      fileLink: material.fileLink,
      uploadDate: material.uploadDate
    }));
    
    res.json(materialsWithCourseName);
  } catch (error) {
    console.error('Error fetching materials:', error);
    res.status(500).json({ message: 'Error fetching materials' });
  }
});

app.get('/api/materials/:id', authenticateToken, async (req, res) => {
  try {
    const material = await Material.findById(req.params.id).populate('course', 'name');
    if (!material) {
      return res.status(404).json({ message: 'Material not found' });
    }
    
    res.json(material);
  } catch (error) {
    console.error('Error fetching material:', error);
    res.status(500).json({ message: 'Error fetching material' });
  }
});

// Updated Material POST route with file upload
app.post('/api/materials', authenticateToken, upload.single('file'), async (req, res) => {
  try {
    const { title, course, type, description } = req.body;
    
    const courseExists = await Course.findById(course);
    if (!courseExists) {
      if (req.file) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({ message: 'Invalid course' });
    }

    let fileLink = '';
    let fileName = '';
    let fileSize = 0;

    if (req.file) {
      // File was uploaded
      fileLink = `/uploads/${req.file.filename}`;
      fileName = req.file.originalname;
      fileSize = req.file.size;
    } else {
      // External link
      fileLink = req.body.fileLink;
      if (!fileLink) {
        return res.status(400).json({ message: 'Either file upload or file link is required' });
      }
    }

    const material = new Material({
      title,
      course,
      type,
      description,
      fileLink,
      fileName,
      fileSize
    });

    await material.save();
    const populatedMaterial = await Material.findById(material._id).populate('course', 'name');

    res.status(201).json({
      ...populatedMaterial.toObject(),
      fileSize: fileSize,
      fileName: fileName
    });
  } catch (error) {
    // Delete uploaded file if there's an error
    if (req.file) {
      fs.unlinkSync(req.file.path);
    }
    console.error('Error creating material:', error);
    res.status(500).json({ message: 'Error creating material' });
  }
});

// Updated Material PUT route with file upload
app.put('/api/materials/:id', authenticateToken, upload.single('file'), async (req, res) => {
  try {
    const { title, course, type, description } = req.body;
    
    const existingMaterial = await Material.findById(req.params.id);
    if (!existingMaterial) {
      if (req.file) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(404).json({ message: 'Material not found' });
    }

    let fileLink = existingMaterial.fileLink;
    let fileName = existingMaterial.fileName;
    let fileSize = existingMaterial.fileSize;

    if (req.file) {
      // Delete old file if it exists and was uploaded (not external link)
      if (existingMaterial.fileLink && existingMaterial.fileLink.startsWith('/uploads/')) {
        const oldFilePath = path.join(__dirname, existingMaterial.fileLink);
        if (fs.existsSync(oldFilePath)) {
          fs.unlinkSync(oldFilePath);
        }
      }
      
      // Use new file
      fileLink = `/uploads/${req.file.filename}`;
      fileName = req.file.originalname;
      fileSize = req.file.size;
    } else if (req.body.fileLink && req.body.fileLink !== existingMaterial.fileLink) {
      // External link was updated
      if (existingMaterial.fileLink && existingMaterial.fileLink.startsWith('/uploads/')) {
        const oldFilePath = path.join(__dirname, existingMaterial.fileLink);
        if (fs.existsSync(oldFilePath)) {
          fs.unlinkSync(oldFilePath);
        }
      }
      fileLink = req.body.fileLink;
      fileName = '';
      fileSize = 0;
    }

    const material = await Material.findByIdAndUpdate(
      req.params.id,
      { 
        title, 
        course, 
        type, 
        description, 
        fileLink,
        fileName,
        fileSize
      },
      { new: true, runValidators: true }
    ).populate('course', 'name');

    res.json(material);
  } catch (error) {
    if (req.file) {
      fs.unlinkSync(req.file.path);
    }
    console.error('Error updating material:', error);
    res.status(500).json({ message: 'Error updating material' });
  }
});

// Updated Material DELETE route with file cleanup
app.delete('/api/materials/:id', authenticateToken, async (req, res) => {
  try {
    const material = await Material.findById(req.params.id);
    if (!material) {
      return res.status(404).json({ message: 'Material not found' });
    }

    // Delete the file from filesystem if it was uploaded
    if (material.fileLink && material.fileLink.startsWith('/uploads/')) {
      const filePath = path.join(__dirname, material.fileLink);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    await Material.findByIdAndDelete(req.params.id);
    res.json({ message: 'Material deleted successfully' });
  } catch (error) {
    console.error('Error deleting material:', error);
    res.status(500).json({ message: 'Error deleting material' });
  }
});

// ==================== FRONTEND ROUTES ====================

// Serve admin dashboard
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../Frontend', 'index.html'));
})


// Serve student portal
app.get('/student-portal', (req, res) => {
  res.sendFile(path.join(__dirname, '../Frontend', 'student-portal.html'));
});

// Error handling middleware
// Updated error handling middleware
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'File size too large. Maximum size is 15MB.' });
    }
  }
  
  res.status(500).json({ message: 'Internal server error' });
});
// File download route
app.get('/api/materials/download/:id', authenticateToken, async (req, res) => {
  try {
    const material = await Material.findById(req.params.id);
    if (!material) {
      return res.status(404).json({ message: 'Material not found' });
    }

    if (!material.fileLink.startsWith('/uploads/')) {
      return res.status(400).json({ message: 'This material is an external link' });
    }

    const filePath = path.join(__dirname, material.fileLink);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'File not found' });
    }

    res.download(filePath, material.fileName || 'download');
  } catch (error) {
    console.error('Error downloading file:', error);
    res.status(500).json({ message: 'Error downloading file' });
  }
});
// Start server
const startServer = async () => {
  try {
    console.log('Starting EduManager Server...\n');
    await connectDB();
    await initializeDefaultData();
    
    app.listen(PORT, () => {
      console.log('\n==========================================');
      console.log(' EduManager Server Started Successfully!');
      console.log(' ==========================================');
      console.log(` Local: http://localhost:${PORT}`);
      console.log(` Admin Dashboard: http://localhost:${PORT}/`);
      console.log(` Student Portal: http://localhost:${PORT}/student-portal`);
      console.log(` API: http://localhost:${PORT}/api/`);
      console.log('');
      console.log(' ADMIN LOGIN CREDENTIALS:');
      console.log(' Username: ravindu');
      console.log(' Password: 07132');
      console.log('');
      console.log(' STUDENT LOGIN CREDENTIALS:');
      console.log(' Username: johnsmith / emmajohnson');
      console.log(' Password: student123');
      console.log('');
      console.log('💡 Students can login from the main login page!');
      console.log(' ==========================================\n');
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

module.exports = app;