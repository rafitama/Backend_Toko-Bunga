import { Router } from "express";

import {
  getProfile,
  updateProfile,
  changePassword,
} from "../controllers/userController";

import { authenticate } from "../middlewares/authMiddleware";
import upload from "../middlewares/uploadMiddleware";

const router = Router();

router.get("/profile", authenticate, getProfile);

router.put(
  "/profile",
  authenticate,
  upload.single("foto_profil"),
  updateProfile,
);

router.put("/change-password", authenticate, changePassword);

export default router;
